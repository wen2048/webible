import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BottomSheetModal } from '../components/BottomSheetModal';
import { ToastBanner } from '../components/ToastBanner';
import { THEMES } from '../constants/themes';
import { userDbDriver } from '../db/bibleRepo';
import { RootStackParamList } from '../navigation/types';
import { useAppStore } from '../store/useAppStore';
import { NoteRecord } from '../types/bible';
import { formatRelativeTime } from '../utils/textHelpers';

type Props = NativeStackScreenProps<RootStackParamList, 'Notes'>;

export function NotesScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const books = useAppStore((s) => s.books);
  const currentBookIndex = useAppStore((s) => s.bookIndex);
  const currentChapter = useAppStore((s) => s.chapter);
  const appearance = useAppStore((s) => s.appearance);
  const navigateTo = useAppStore((s) => s.navigateTo);
  const bumpUserDataRev = useAppStore((s) => s.bumpUserDataRev);
  const theme = THEMES[appearance.theme];

  const params = route.params;
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [noteBook, setNoteBook] = useState(params?.createFor?.bookIndex ?? currentBookIndex);
  const [noteChapter, setNoteChapter] = useState(params?.createFor?.chapter ?? currentChapter);
  const [noteSection, setNoteSection] = useState(params?.createFor?.section ?? 1);
  const [noteFlag, setNoteFlag] = useState(params?.createFor?.flag ?? 0);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [versePreview, setVersePreview] = useState(params?.createFor?.verseText ?? '');

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const loadNotes = async () => {
    const all = await userDbDriver.getNotes();
    setNotes(all);
  };

  useEffect(() => {
    loadNotes();
  }, []);

  useEffect(() => {
    if (params?.createFor) {
      setEditingId(undefined);
      setNoteBook(params.createFor.bookIndex);
      setNoteChapter(params.createFor.chapter);
      setNoteSection(params.createFor.section);
      setNoteFlag(params.createFor.flag);
      setVersePreview(params.createFor.verseText);
      setNoteTitle('');
      setNoteBody('');
      setEditorOpen(true);
    }
  }, [params?.createFor]);

  const filteredNotes = useMemo(() => {
    let list = notes;
    if (params?.filterBookIndex && params?.filterChapter && params?.filterSection) {
      list = list.filter(
        (n) =>
          n.book_index === params.filterBookIndex &&
          n.chapter === params.filterChapter &&
          n.section === params.filterSection
      );
    }
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (n) => n.note.toLowerCase().includes(q) || (n.title ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [notes, params, search]);

  const openNewNote = () => {
    setEditingId(undefined);
    setNoteBook(params?.filterBookIndex ?? currentBookIndex);
    setNoteChapter(params?.filterChapter ?? currentChapter);
    setNoteSection(params?.filterSection ?? 1);
    setNoteFlag(0);
    setVersePreview('');
    setNoteTitle('');
    setNoteBody('');
    setEditorOpen(true);
  };

  const openEditNote = (item: NoteRecord) => {
    setEditingId(item._id);
    setNoteBook(item.book_index);
    setNoteChapter(item.chapter);
    setNoteSection(item.section);
    setNoteFlag(item.flag);
    setVersePreview('');
    setNoteTitle(item.title ?? '');
    setNoteBody(item.note);
    setEditorOpen(true);
  };

  const handleSave = async () => {
    if (!noteBody.trim()) {
      setToast('请填写笔记内容');
      return;
    }
    await userDbDriver.saveNote({
      _id: editingId,
      version: 'rcuv',
      book_index: noteBook,
      chapter: noteChapter,
      section: noteSection,
      flag: noteFlag,
      title: noteTitle.trim(),
      note: noteBody.trim(),
      time: new Date().toISOString(),
    });
    bumpUserDataRev();
    await loadNotes();
    setEditorOpen(false);
    setToast('保存成功');
  };

  const handleDelete = (item: NoteRecord) => {
    const doDel = async () => {
      await userDbDriver.deleteNote(item._id);
      bumpUserDataRev();
      await loadNotes();
      setToast('删除成功');
    };
    if (Platform.OS === 'web') {
      doDel();
      return;
    }
    Alert.alert('删除笔记', '确认删除这条笔记吗？', [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: doDel },
    ]);
  };

  const filterTitle =
    params?.filterBookIndex && params?.filterChapter
      ? `${bookMap.get(params.filterBookIndex)?.name_zh ?? ''} ${params.filterChapter}:${params.filterSection ?? ''}`
      : '笔记列表';

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.topBar,
          { paddingTop: Math.max(insets.top, 8), backgroundColor: theme.surface, borderBottomColor: theme.divider },
        ]}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: theme.text }]}>{filterTitle}</Text>
        <TouchableOpacity onPress={openNewNote} style={[styles.addBtn, { backgroundColor: theme.accent }]}>
          <Ionicons name="add" size={16} color={theme.accentText} />
          <Text style={[styles.addBtnText, { color: theme.accentText }]}>新增笔记</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.searchWrap, { backgroundColor: theme.surface, borderBottomColor: theme.divider }]}>
        <View style={[styles.searchBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.cardBorder }]}>
          <Ionicons name="search" size={16} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="搜索笔记内容…"
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.text }]}
          />
        </View>
      </View>

      <FlatList
        data={filteredNotes}
        keyExtractor={(item) => String(item._id)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="create-outline" size={44} color={theme.textMuted} />
            <Text style={[styles.emptyTitle, { color: theme.textSecondary }]}>暂无灵修笔记</Text>
            <Text style={[styles.emptySub, { color: theme.textMuted }]}>
              点击右上角「新增笔记」或在经文页点按任意经节记录亮光
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const b = bookMap.get(item.book_index);
          return (
            <TouchableOpacity
              onPress={() => openEditNote(item)}
              style={[styles.noteCard, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}
            >
              <View style={styles.noteHeader}>
                <TouchableOpacity
                  onPress={() => {
                    navigateTo(item.book_index, item.chapter, item.section);
                    navigation.navigate('Reader');
                  }}
                >
                  <Text style={[styles.noteRef, { color: theme.accent }]}>
                    {b?.name_zh ?? `书卷${item.book_index}`} {item.chapter}:{item.section} ›
                  </Text>
                </TouchableOpacity>
                <View style={styles.noteHeaderRight}>
                  <Text style={[styles.noteTime, { color: theme.textMuted }]}>{formatRelativeTime(item.time)}</Text>
                  <TouchableOpacity onPress={() => handleDelete(item)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={theme.textMuted} />
                  </TouchableOpacity>
                </View>
              </View>
              {item.title ? <Text style={[styles.noteTitle, { color: theme.text }]}>{item.title}</Text> : null}
              <Text style={[styles.noteBody, { color: theme.textSecondary }]} numberOfLines={4}>
                {item.note}
              </Text>
            </TouchableOpacity>
          );
        }}
      />

      {/* Note Editor Modal */}
      <BottomSheetModal
        visible={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? '编辑笔记' : '新增笔记'}
        subtitle={`${bookMap.get(noteBook)?.name_zh ?? ''} ${noteChapter}:${noteSection}`}
        theme={theme}
        headerRight={
          <TouchableOpacity onPress={handleSave} style={[styles.savePill, { backgroundColor: theme.accent }]}>
            <Text style={{ color: theme.accentText, fontSize: 13, fontWeight: '700' }}>保存</Text>
          </TouchableOpacity>
        }
      >
        {versePreview ? (
          <View style={[styles.quoteBox, { backgroundColor: theme.surfaceElevated, borderLeftColor: theme.accent }]}>
            <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 20 }}>{versePreview}</Text>
          </View>
        ) : null}

        <TextInput
          value={noteTitle}
          onChangeText={setNoteTitle}
          placeholder="标题（可选）"
          placeholderTextColor={theme.textMuted}
          style={[
            styles.titleInput,
            { backgroundColor: theme.surfaceElevated, color: theme.text, borderColor: theme.cardBorder },
          ]}
        />

        <TextInput
          value={noteBody}
          onChangeText={setNoteBody}
          placeholder="在这里填写笔记、亮光与祷告…"
          placeholderTextColor={theme.textMuted}
          multiline
          textAlignVertical="top"
          style={[
            styles.bodyInput,
            { backgroundColor: theme.surfaceElevated, color: theme.text, borderColor: theme.cardBorder },
          ]}
        />
      </BottomSheetModal>

      <ToastBanner message={toast} onDismiss={() => setToast(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: 8 },
  topTitle: { fontSize: 17, fontWeight: '700' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  addBtnText: { fontSize: 13, fontWeight: '700' },
  searchWrap: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    minHeight: 40,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 2 },
  list: { padding: 14, gap: 10, paddingBottom: 32 },
  empty: { alignItems: 'center', paddingVertical: 72, gap: 10 },
  emptyTitle: { fontSize: 16, fontWeight: '600' },
  emptySub: { fontSize: 13, textAlign: 'center', paddingHorizontal: 28 },
  noteCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  noteHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  noteRef: { fontSize: 13, fontWeight: '700' },
  noteHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noteTime: { fontSize: 11 },
  noteTitle: { fontSize: 15, fontWeight: '700' },
  noteBody: { fontSize: 14, lineHeight: 22 },
  savePill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12 },
  quoteBox: {
    padding: 10,
    borderRadius: 8,
    borderLeftWidth: 3,
    marginBottom: 12,
  },
  titleInput: {
    minHeight: 46,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 10,
  },
  bodyInput: {
    minHeight: 170,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 15,
    lineHeight: 23,
  },
});
