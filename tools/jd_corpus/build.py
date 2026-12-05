#!/usr/bin/env python3
"""Builds a corpus of real Assistant Professor job ads in Commerce and
Management (all of India), used to design and test the cover-letter rules.

Sources (public pages, fetched slowly):
  - FacultyPlus category feeds: Commerce and MBA, paged back ~2 years,
    then each post's full text.
  - LinkedIn's logged-out job search across India, then each post's description.

Output: data/jd-corpus/jds-<source>.jsonl (with --only), one ad per line:
  {id, source, url, title, org, location, posted, text}
Re-running resumes: ads already in the file are skipped.

Usage: python3 tools/jd_corpus/build.py [--facultyplus-pages 30] [--linkedin-max 800]
"""
import argparse
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'data' / 'jd-corpus'
OUT = DIR / 'jds.jsonl'  # set per source in main; merge.py combines them
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'
DELAY = 1.3  # seconds between requests to the same site

ROLE = re.compile(r'assistant\s*(/\s*associate\s*)?prof|asst\.?\s*prof', re.I)
FIELD = re.compile(
    r'commerce|management|\bmba\b|\bbba\b|b\.?\s?com|m\.?\s?com|business|finance|financial|accounting|accountancy|'
    r'marketing|human resource|\bhrm?\b|economics|banking|insurance|taxation|entrepreneurship|operations|'
    r'analytics|international business|supply chain|organi[sz]ational behaviou?r|strategy',
    re.I,
)


def get(url, timeout=30):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode('utf-8', 'replace')


def text_of(fragment):
    t = re.sub(r'<(script|style)[^>]*>.*?</\1>', ' ', fragment, flags=re.S | re.I)
    t = re.sub(r'<(br|/p|/li|/h\d|/tr|/div)[^>]*>', '\n', t, flags=re.I)
    t = re.sub(r'<[^>]+>', ' ', t)
    t = html.unescape(t)
    t = re.sub(r'[ \t\xa0]+', ' ', t)
    return re.sub(r'\n\s*\n+', '\n', t).strip()


def load_seen():
    seen = set()
    if OUT.exists():
        for line in OUT.open():
            try:
                seen.add(json.loads(line)['id'])
            except Exception:
                pass
    return seen


def save(rec):
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open('a') as f:
        f.write(json.dumps(rec, ensure_ascii=False) + '\n')


# ---------- FacultyPlus ----------
FP_CATEGORIES = ['arts-and-science/commerce', 'mba']


def facultyplus(pages, seen, max_posts, workers):
    cache = DIR / '.facultyplus-links.json'
    links = {}
    if cache.exists():
        links = {k: tuple(v) for k, v in json.loads(cache.read_text()).items()}
    for cat in ([] if links else FP_CATEGORIES):
        empty = 0
        for p in range(1, pages + 1):
            url = f'https://www.facultyplus.com/category/{cat}/feed/?paged={p}'
            xml = ''
            for attempt in range(3):
                try:
                    xml = get(url)
                    if '<item>' in xml:
                        break
                except Exception as e:
                    print(f'  feed {cat} p{p}: {e}', file=sys.stderr)
                time.sleep(DELAY * (attempt + 2))
            items = re.findall(r'<item>(.*?)</item>', xml, re.S)
            if not items:
                empty += 1
                if empty >= 3:
                    break
                continue
            empty = 0
            for it in items:
                link = re.search(r'<link>(.*?)</link>', it).group(1).strip()
                title = html.unescape(re.sub(r'<!\[CDATA\[|\]\]>', '', re.search(r'<title>(.*?)</title>', it, re.S).group(1))).strip()
                date = (re.search(r'<pubDate>(.*?)</pubDate>', it) or [None, None])[1]
                links.setdefault(link, (title, date))
            print(f'FacultyPlus {cat} page {p}: {len(links)} posts so far', flush=True)
            time.sleep(DELAY)
    DIR.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(links))

    # Newest first; a few workers in parallel, each pausing between requests.
    todo = [(l, t, d) for l, (t, d) in list(links.items())[:max_posts] if 'fp:' + l.rstrip('/').rsplit('/', 1)[-1] not in seen]
    print(f'FacultyPlus: {len(todo)} posts to read with {workers} workers', flush=True)
    from concurrent.futures import ThreadPoolExecutor
    import threading
    lock = threading.Lock()
    state = {'done': 0, 'kept': 0}

    def one(item):
        link, title, date = item
        rid = 'fp:' + link.rstrip('/').rsplit('/', 1)[-1]
        try:
            page = get(link)
        except Exception as e:
            print(f'  post failed {link}: {e}', file=sys.stderr)
            time.sleep(DELAY * 2)
            return
        m = re.search(r'class="td-post-content[^"]*"[^>]*>(.*?)(?:<div class="td-post-source-tags|<footer|<div class="td-post-sharing-bottom)', page, re.S)
        body = text_of(m.group(1) if m else '')
        # Keep only ads that are for Assistant Professors in our field.
        with lock:
            state['done'] += 1
            if body and ROLE.search(body) and FIELD.search(body):
                save({'id': rid, 'source': 'FacultyPlus', 'url': link, 'title': title, 'org': title, 'location': None, 'posted': date, 'text': body[:8000]})
                seen.add(rid)
                state['kept'] += 1
            if state['done'] % 50 == 0:
                print(f"FacultyPlus posts read {state['done']}/{len(todo)}, kept {state['kept']}", flush=True)
        time.sleep(DELAY)

    with ThreadPoolExecutor(workers) as ex:
        list(ex.map(one, todo))
    return state['kept']


# ---------- LinkedIn ----------
LI_BASE = 'https://www.linkedin.com/jobs-guest/jobs/api'
LI_KEYWORDS = [
    'Assistant Professor Commerce', 'Assistant Professor Management', 'Assistant Professor Finance',
    'Assistant Professor Accounting', 'Assistant Professor Marketing', 'Assistant Professor Human Resource',
    'Assistant Professor Business Administration', 'Assistant Professor MBA', 'Assistant Professor BBA',
    'Assistant Professor Business Analytics', 'Assistant Professor Economics', 'Assistant Professor Operations Management',
]


def linkedin(max_posts, seen):
    cards = {}
    for kw in LI_KEYWORDS:
        for start in range(0, 400, 10):
            qs = urllib.parse.urlencode({'keywords': kw, 'location': 'India', 'start': start})
            try:
                page = get(f'{LI_BASE}/seeMoreJobPostings/search?{qs}')
            except Exception as e:
                print(f'  LinkedIn search {kw} @{start}: {e}', file=sys.stderr)
                time.sleep(DELAY * 4)
                break
            found = re.findall(r'data-entity-urn="urn:li:jobPosting:(\d+)".*?base-search-card__title">\s*(.*?)\s*</h3>.*?base-search-card__subtitle">(.*?)</h4>.*?job-search-card__location">\s*(.*?)\s*</span>(?:.*?datetime="([^"]+)")?', page, re.S)
            if not found:
                break
            for jid, title, org, loc, dt in found:
                title = html.unescape(re.sub(r'<[^>]+>', '', title)).strip()
                if ROLE.search(title):
                    cards.setdefault(jid, (title, text_of(org), html.unescape(loc).strip(), dt or None))
            time.sleep(DELAY)
        print(f'LinkedIn "{kw}": {len(cards)} Assistant Professor posts so far', flush=True)

    kept = 0
    for jid, (title, org, loc, dt) in list(cards.items())[:max_posts]:
        rid = f'li:{jid}'
        if rid in seen:
            continue
        try:
            page = get(f'{LI_BASE}/jobPosting/{jid}')
        except Exception as e:
            print(f'  LinkedIn post {jid}: {e}', file=sys.stderr)
            time.sleep(DELAY * 3)
            continue
        m = re.search(r'show-more-less-html__markup[^"]*"[^>]*>(.*?)</div>', page, re.S)
        body = text_of(m.group(1) if m else '')
        if body and FIELD.search(title + ' ' + body):
            save({'id': rid, 'source': 'LinkedIn', 'url': f'https://www.linkedin.com/jobs/view/{jid}', 'title': title, 'org': org, 'location': loc, 'posted': dt, 'text': body[:8000]})
            seen.add(rid)
            kept += 1
        if kept % 25 == 0:
            print(f'LinkedIn descriptions kept {kept}', flush=True)
        time.sleep(DELAY)
    return kept


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--facultyplus-pages', type=int, default=30)
    ap.add_argument('--linkedin-max', type=int, default=800)
    ap.add_argument('--facultyplus-max', type=int, default=1700)
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--only', choices=['facultyplus', 'linkedin'])
    a = ap.parse_args()
    if a.only:
        OUT = DIR / f'jds-{a.only}.jsonl'
    seen = load_seen()
    print(f'{len(seen)} ads already in {OUT}')
    if a.only != 'linkedin':
        print('FacultyPlus: kept', facultyplus(a.facultyplus_pages, seen, a.facultyplus_max, a.workers))
    if a.only != 'facultyplus':
        print('LinkedIn: kept', linkedin(a.linkedin_max, seen))
    print('Total ads:', len(load_seen()))
