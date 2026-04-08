import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  Alert, StyleSheet, Modal, ScrollView, Animated,
  ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';

const API_CLIENTS = 'http://192.168.137.28/api/clients.php';

const C = {
  bg:         '#0f172a',
  surface:    '#1e293b',
  surfaceAlt: '#273549',
  border:     '#334155',
  accent:     '#38bdf8',
  accentDark: '#0284c7',
  success:    '#34d399',
  danger:     '#f87171',
  warn:       '#fbbf24',
  purple:     '#a78bfa',
  text:       '#f1f5f9',
  textMuted:  '#94a3b8',
  textDim:    '#64748b',
  white:      '#ffffff',
};

const fmt = (n) => parseInt(n || 0).toLocaleString('fr-FR');

function AnimatedRow({ children, index }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1, duration: 280, delay: index * 40, useNativeDriver: true,
    }).start();
  }, []);
  return (
    <Animated.View style={{
      opacity: anim,
      transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
    }}>
      {children}
    </Animated.View>
  );
}

function Field({ label, icon, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={s.fieldWrap}>
      <Text style={s.fieldLabel}>{icon}  {label}</Text>
      <TextInput
        style={[s.input, focused && s.inputFocused]}
        placeholderTextColor={C.textDim}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...props}
      />
    </View>
  );
}

const EMPTY_FORM = { nom: '', prenom: '', email: '', telephone: '', adresse: '' };

export default function ClientsScreen() {
  const [clients, setClients]     = useState([]);
  const [loading, setLoading]     = useState(false);
  const [search, setSearch]       = useState('');
  const [modalVisible, setModal]  = useState(false);
  const [editTarget, setEdit]     = useState(null);   // null = ajout
  const [form, setForm]           = useState(EMPTY_FORM);
  const [saving, setSaving]       = useState(false);

  useEffect(() => { fetchClients(); }, []);

  const fetchClients = async () => {
    setLoading(true);
    try {
      const res  = await fetch(API_CLIENTS);
      const data = await res.json();
      setClients(data);
    } catch (e) {
      Alert.alert('Erreur réseau', e.message);
    } finally {
      setLoading(false);
    }
  };

  const setField = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const openAdd = () => {
    setEdit(null);
    setForm(EMPTY_FORM);
    setModal(true);
  };

  const openEdit = (item) => {
    setEdit(item);
    setForm({
      nom:       item.nom       || '',
      prenom:    item.prenom    || '',
      email:     item.email     || '',
      telephone: item.telephone || '',
      adresse:   item.adresse   || '',
    });
    setModal(true);
  };

  const saveClient = async () => {
    if (!form.nom.trim()) {
      Alert.alert('Champ requis', 'Le nom du client est obligatoire.');
      return;
    }
    setSaving(true);
    try {
      const method = editTarget ? 'PUT' : 'POST';
      const body   = editTarget ? { id: editTarget.id, ...form } : form;
      const res    = await fetch(API_CLIENTS, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setModal(false);
      fetchClients();
    } catch (e) {
      Alert.alert('Erreur', e.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteClient = (item) => {
    Alert.alert('Confirmer', `Supprimer "${item.nom} ${item.prenom}" ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer', style: 'destructive',
        onPress: async () => {
          try {
            await fetch(API_CLIENTS, {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: item.id }),
            });
            fetchClients();
          } catch (e) { Alert.alert('Erreur', e.message); }
        },
      },
    ]);
  };

  const filtered = useMemo(() => {
    if (!search.trim()) return clients;
    const q = search.toLowerCase();
    return clients.filter(c =>
      `${c.nom} ${c.prenom}`.toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.telephone || '').includes(q)
    );
  }, [clients, search]);

  const totalAchats = clients.reduce((a, c) => a + parseFloat(c.total_achats || 0), 0);

  const renderItem = ({ item, index }) => {
    const initials = `${(item.nom||'?')[0]}${(item.prenom||'')[0]||''}`.toUpperCase();
    const couleurInitiale = ['#38bdf8','#34d399','#a78bfa','#fbbf24','#f87171'][item.id % 5];
    return (
      <AnimatedRow index={index}>
        <View style={s.card}>
          <View style={[s.avatar, { backgroundColor: couleurInitiale + '22', borderColor: couleurInitiale }]}>
            <Text style={[s.avatarText, { color: couleurInitiale }]}>{initials}</Text>
          </View>
          <View style={s.cardBody}>
            <Text style={s.cardName}>{item.nom} {item.prenom}</Text>
            <View style={s.cardMeta}>
              {item.telephone ? <Text style={s.metaPill}>📞 {item.telephone}</Text> : null}
              {item.email     ? <Text style={s.metaPill}>✉️ {item.email}</Text>     : null}
            </View>
            {item.adresse ? <Text style={s.cardAddr} numberOfLines={1}>📍 {item.adresse}</Text> : null}
          </View>
          <View style={s.cardRight}>
            <Text style={s.achatVal}>{fmt(item.total_achats)}</Text>
            <Text style={s.achatLabel}>Ar · {item.nb_achats} vente{item.nb_achats>1?'s':''}</Text>
            <View style={s.cardActions}>
              <TouchableOpacity style={s.iconBtn} onPress={() => openEdit(item)}>
                <Text style={s.iconBtnTxt}>✏️</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.iconBtn, s.iconBtnDanger]} onPress={() => deleteClient(item)}>
                <Text style={s.iconBtnTxt}>🗑️</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </AnimatedRow>
    );
  };

  return (
    <View style={s.wrap}>
      {/* Stats banner */}
      <View style={s.statsBanner}>
        <View style={s.statItem}>
          <Text style={[s.statVal, { color: C.accent }]}>{clients.length}</Text>
          <Text style={s.statLbl}>Clients</Text>
        </View>
        <View style={s.statDivider} />
        <View style={s.statItem}>
          <Text style={[s.statVal, { color: C.success }]}>{fmt(totalAchats)}</Text>
          <Text style={s.statLbl}>Total achats (Ar)</Text>
        </View>
        <TouchableOpacity style={s.addFab} onPress={openAdd}>
          <Text style={s.addFabText}>➕ Nouveau</Text>
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={s.searchWrap}>
        <Text style={s.searchIcon}>🔍</Text>
        <TextInput
          style={s.searchInput}
          placeholder="Rechercher nom, tél, email…"
          placeholderTextColor={C.textDim}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')} style={s.clearBtn}>
            <Text style={{ color: C.textDim }}>✕</Text>
          </TouchableOpacity>
        )}
      </View>
      {search.length > 0 && (
        <Text style={s.resultCount}>{filtered.length} résultat{filtered.length !== 1 ? 's' : ''}</Text>
      )}

      {/* List */}
      {loading ? (
        <View style={s.loadingBox}>
          <ActivityIndicator size="large" color={C.accent} />
          <Text style={s.loadingText}>Chargement…</Text>
        </View>
      ) : (
        <FlatList
        style={{ flex: 1 }}
          data={filtered}
          keyExtractor={item => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={s.emptyBox}>
              <Text style={s.emptyIcon}>👥</Text>
              <Text style={s.emptyText}>Aucun client trouvé</Text>
              <TouchableOpacity onPress={openAdd}>
                <Text style={s.emptyLink}>Ajouter le premier client →</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* Modal ajout / modif */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={s.modalOverlay}>
            <View style={s.modalBox}>
              <View style={s.modalHeader}>
                <Text style={s.modalTitle}>
                  {editTarget ? '✏️ Modifier le client' : '➕ Nouveau client'}
                </Text>
                <TouchableOpacity onPress={() => setModal(false)}>
                  <Text style={s.modalClose}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field label="Nom *" icon="👤" placeholder="Dupont" value={form.nom} onChangeText={v => setField('nom', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Prénom" icon="👤" placeholder="Jean" value={form.prenom} onChangeText={v => setField('prenom', v)} />
                  </View>
                </View>
                <Field label="Téléphone" icon="📞" placeholder="+261 34 …" keyboardType="phone-pad" value={form.telephone} onChangeText={v => setField('telephone', v)} />
                <Field label="Email" icon="✉️" placeholder="client@example.com" keyboardType="email-address" autoCapitalize="none" value={form.email} onChangeText={v => setField('email', v)} />
                <Field label="Adresse" icon="📍" placeholder="Antananarivo…" value={form.adresse} onChangeText={v => setField('adresse', v)} multiline numberOfLines={2} />

                <TouchableOpacity style={[s.btnPrimary, saving && { opacity: 0.6 }]} onPress={saveClient} disabled={saving}>
                  {saving
                    ? <ActivityIndicator color={C.white} />
                    : <Text style={s.btnPrimaryText}>{editTarget ? '💾 Enregistrer' : '➕ Ajouter le client'}</Text>
                  }
                </TouchableOpacity>
                <TouchableOpacity style={s.btnSecondary} onPress={() => setModal(false)}>
                  <Text style={s.btnSecondaryText}>Annuler</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  wrap:           { flex: 1 },
  statsBanner:    { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, marginHorizontal: 16, marginTop: 10, marginBottom: 12, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: C.border },
  statItem:       { flex: 1, alignItems: 'center' },
  statVal:        { fontSize: 20, fontWeight: '800' },
  statLbl:        { color: C.textDim, fontSize: 11, marginTop: 2 },
  statDivider:    { width: 1, height: 36, backgroundColor: C.border, marginHorizontal: 12 },
  addFab:         { backgroundColor: C.accentDark, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14 },
  addFabText:     { color: C.white, fontWeight: '700', fontSize: 13 },
  searchWrap:     { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 12, marginHorizontal: 16, marginBottom: 4, paddingHorizontal: 12, borderWidth: 1, borderColor: C.border },
  searchIcon:     { fontSize: 15, marginRight: 8 },
  searchInput:    { flex: 1, color: C.text, fontSize: 14, paddingVertical: 12 },
  clearBtn:       { padding: 6 },
  resultCount:    { color: C.textDim, fontSize: 11, marginLeft: 20, marginBottom: 8 },
  card:           { backgroundColor: C.surface, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.border },
  avatar:         { width: 44, height: 44, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText:     { fontWeight: '800', fontSize: 16 },
  cardBody:       { flex: 1 },
  cardName:       { color: C.text, fontWeight: '700', fontSize: 14, marginBottom: 4 },
  cardMeta:       { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 2 },
  metaPill:       { backgroundColor: C.surfaceAlt, color: C.textMuted, fontSize: 10, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20 },
  cardAddr:       { color: C.textDim, fontSize: 10, marginTop: 2 },
  cardRight:      { alignItems: 'flex-end', marginLeft: 10 },
  achatVal:       { color: C.success, fontWeight: '800', fontSize: 14 },
  achatLabel:     { color: C.textDim, fontSize: 9, marginBottom: 6 },
  cardActions:    { flexDirection: 'row', gap: 6 },
  iconBtn:        { backgroundColor: C.surfaceAlt, borderRadius: 8, padding: 6 },
  iconBtnDanger:  { backgroundColor: '#3b1f1f' },
  iconBtnTxt:     { fontSize: 13 },
  loadingBox:     { alignItems: 'center', paddingVertical: 60 },
  loadingText:    { color: C.textDim, marginTop: 12, fontSize: 14 },
  emptyBox:       { alignItems: 'center', paddingVertical: 60 },
  emptyIcon:      { fontSize: 48, marginBottom: 12 },
  emptyText:      { color: C.textDim, fontSize: 15, marginBottom: 8 },
  emptyLink:      { color: C.accent, fontWeight: '700', fontSize: 14 },
  fieldWrap:      { marginBottom: 12 },
  fieldLabel:     { color: C.textMuted, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input:          { backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 12, color: C.text, fontSize: 14 },
  inputFocused:   { borderColor: C.accent },
  modalOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalBox:       { backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, maxHeight: '90%' },
  modalHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle:     { fontSize: 18, fontWeight: '800', color: C.text },
  modalClose:     { color: C.textDim, fontSize: 20 },
  btnPrimary:     { backgroundColor: C.accentDark, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 8 },
  btnPrimaryText: { color: C.white, fontWeight: '700', fontSize: 15 },
  btnSecondary:   { backgroundColor: C.surfaceAlt, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 10 },
  btnSecondaryText:{ color: C.textMuted, fontWeight: '600', fontSize: 14 },
});
