import { createElement, useEffect } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

// In a browser the notice is shown through Google's document viewer in a frame,
// with a link to open the PDF itself in a new tab.
const viewerUrl = (url: string) => `https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(url)}`;

export function PdfViewer({ doc, onClose }: { doc: { url: string; title: string } | null; onClose: () => void }) {
  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doc, onClose]);
  if (!doc) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={st.screen}>
        <View style={st.bar}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
            <Text style={st.btn}>✕ Close</Text>
          </Pressable>
          <Text style={st.title} numberOfLines={1}>{doc.title}</Text>
          <Pressable onPress={() => Linking.openURL(doc.url)} hitSlop={10} accessibilityRole="link">
            <Text style={st.btn}>Open PDF ↗</Text>
          </Pressable>
        </View>
        {createElement('iframe', { src: viewerUrl(doc.url), style: { flex: 1, border: 0, width: '100%' }, title: doc.title })}
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#E4E7EC' },
  title: { flex: 1, fontSize: 14, fontWeight: '600', color: '#1B1F24' },
  btn: { fontSize: 14, fontWeight: '700', color: '#1F4E79' },
});
