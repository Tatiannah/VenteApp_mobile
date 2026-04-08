import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  Alert, StyleSheet, Modal, ScrollView, Animated,
  ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';

const API_PRODUITS = 'http://192.168.137.28/api/produits.php';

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

const CATEGORIES = ['', 'Alimentaire', 'Électronique', 'Vêtement', 'Hygiène', 'Bureau', 'Autre'];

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

function StockBadge({ stock, stockMin }) {
  const s_int = parseInt(stock || 0);
  const m_int = parseInt(stockMin || 5);
  if (s_int <= 0)        return <View style={[sb.badge, { backgroundColor: '#3b1f1f', borderColor: C.danger }]}><Text style={[sb.badgeText, { color: C.danger }]}>Rupture</Text></View>;
  if (s_int <= m_int)    return <View style={[sb.badge, { backgroundColor: '#3b2a0f', borderColor: C.warn }]}><Text style={[sb.badgeText, { color: C.warn }]}>Faible</Text></View>;
  return <View style={[sb.badge, { backgroundColor: '#0f2e22', borderColor: C.success }]}><Text style={[sb.badgeText, { color: C.success }]}>En stock</Text></View>;
}
const sb = StyleSheet.create({
  badge:     { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
  badgeText: { fontSize: 10, fontWeight: '700' },
});

const EMPTY_FORM = {
  numProduit: '', design: '', prix_achat: '', prix_vente: '',
  stock: '', stock_min: '5', categorie: '',
};

export default function ProduitsScreen() {
  const [produits, setProduits]   = useState([]);
  const [loading, setLoading]     = useState(false);
  const [search, setSearch]       = useState('');
  const [filterStock, setFilter]  = useState('all'); // all | low | ok
  const [modalVisible, setModal]  = useState(false);
  const [editTarget, setEdit]     = useState(null);
  const [form, setForm]           = useState(EMPTY_FORM);
  const [saving, setSaving]       = useState(false);
  const [catFilter, setCatFilter] = useState('');

  useEffect(() => { fetchProduits(); }, []);

  const fetchProduits = async () => {
    setLoading(true);
    try {
      const res  = await fetch(API_PRODUITS);
      const data = await res.json();
      setProduits(data);
    } catch (e) {
      Alert.alert('Erreur réseau', e.message);
    } finally {
      setLoading(false);
    }
  };

  const setField = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const openAdd = () => { setEdit(null); setForm(EMPTY_FORM); setModal(true); };
  const openEdit = (item) => {
    setEdit(item);
    setForm({
      numProduit:   item.numProduit   || '',
      design: item.design || '',
      prix_achat:  String(item.prix_achat  || ''),
      prix_vente:  String(item.prix_vente  || ''),
      stock:       String(item.stock       || ''),
      stock_min:   String(item.stock_min   || '5'),
      categorie:   item.categorie   || '',
    });
    setModal(true);
  };

  const saveProduit = async () => {
    if (!form.numProduit.trim() || !form.design.trim() || !form.prix_vente) {
      Alert.alert('Champs requis', 'Numéro de produit, désignation et prix de vente sont obligatoires.');
      return;
    }
    setSaving(true);
    try {
      const method = editTarget ? 'PUT' : 'POST';
      const body   = editTarget ? { id: editTarget.id, ...form } : form;
      const res    = await fetch(API_PRODUITS, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setModal(false);
      fetchProduits();
    } catch (e) {
      Alert.alert('Erreur', e.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteProduit = (item) => {
    Alert.alert('Confirmer', `Supprimer "${item.design}" ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer', style: 'destructive',
        onPress: async () => {
          try {
            await fetch(API_PRODUITS, {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: item.id }),
            });
            fetchProduits();
          } catch (e) { Alert.alert('Erreur', e.message); }
        },
      },
    ]);
  };

  const filtered = useMemo(() => {
    let list = [...produits];
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(p =>
        p.design?.toLowerCase().includes(q) ||
        p.numProduit?.toLowerCase().includes(q) ||
        (p.categorie || '').toLowerCase().includes(q)
      );
    }
    if (catFilter) list = list.filter(p => p.categorie === catFilter);
    if (filterStock === 'low') list = list.filter(p => parseInt(p.stock) <= parseInt(p.stock_min));
    if (filterStock === 'ok')  list = list.filter(p => parseInt(p.stock) >  parseInt(p.stock_min));
    return list;
  }, [produits, search, filterStock, catFilter]);

  // Stats
  const ruptures   = produits.filter(p => parseInt(p.stock||0) <= parseInt(p.stock_min||5)).length;
  const valeurStock = produits.reduce((a, p) => a + parseFloat(p.prix_vente||0) * parseInt(p.stock||0), 0);
  const marge      = produits.reduce((a, p) => a + (parseFloat(p.prix_vente||0) - parseFloat(p.prix_achat||0)) * parseInt(p.stock||0), 0);

  const cats = useMemo(() => [...new Set(produits.map(p => p.categorie).filter(Boolean))], [produits]);

  const renderItem = ({ item, index }) => {
    const marge_u = parseFloat(item.prix_vente||0) - parseFloat(item.prix_achat||0);
    const pct     = item.prix_achat > 0 ? ((marge_u / parseFloat(item.prix_achat)) * 100).toFixed(0) : null;
    return (
      <AnimatedRow index={index}>
        <View style={s.card}>
          <View style={s.cardLeft}>
            <View style={s.refBadge}>
              <Text style={s.refText}>{item.numProduit}</Text>
            </View>
            {item.categorie ? <Text style={s.catText}>{item.categorie}</Text> : null}
          </View>
          <View style={s.cardBody}>
            <Text style={s.cardDesign}>{item.design}</Text>
            <View style={s.cardMeta}>
              <Text style={s.metaPill}>🏷️ {fmt(item.prix_vente)} Ar</Text>
              {item.prix_achat > 0 && pct &&
                <Text style={[s.metaPill, { color: marge_u >= 0 ? C.success : C.danger }]}>
                  {marge_u >= 0 ? '📈' : '📉'} {pct}%
                </Text>
              }
            </View>
            <View style={s.stockRow}>
              <Text style={s.stockQty}>
                Stock : <Text style={{ color: parseInt(item.stock||0) <= parseInt(item.stock_min||5) ? C.warn : C.text, fontWeight: '700' }}>{item.stock}</Text>
                <Text style={s.stockMin}> / min {item.stock_min}</Text>
              </Text>
              <StockBadge stock={item.stock} stockMin={item.stock_min} />
            </View>
          </View>
          <View style={s.cardRight}>
            <TouchableOpacity style={s.iconBtn} onPress={() => openEdit(item)}>
              <Text style={s.iconBtnTxt}>✏️</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.iconBtn, s.iconBtnDanger]} onPress={() => deleteProduit(item)}>
              <Text style={s.iconBtnTxt}>🗑️</Text>
            </TouchableOpacity>
          </View>
        </View>
      </AnimatedRow>
    );
  };

  return (
    <View style={s.wrap}>
      {/* Stats */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.statsScroll}
        contentContainerStyle={s.statsRow}>
        <View style={[s.statCard, { borderLeftColor: C.accent }]}>
          <Text style={[s.statVal, { color: C.accent }]}>{produits.length}</Text>
          <Text style={s.statLbl}>Produits</Text>
        </View>
        <View style={[s.statCard, { borderLeftColor: C.danger }]}>
          <Text style={[s.statVal, { color: C.danger }]}>{ruptures}</Text>
          <Text style={s.statLbl}>Ruptures / faibles</Text>
        </View>
        <View style={[s.statCard, { borderLeftColor: C.success }]}>
          <Text style={[s.statVal, { color: C.success }]}>{fmt(valeurStock)}</Text>
          <Text style={s.statLbl}>Valeur stock (Ar)</Text>
        </View>
        <View style={[s.statCard, { borderLeftColor: C.purple }]}>
          <Text style={[s.statVal, { color: C.purple }]}>{fmt(marge)}</Text>
          <Text style={s.statLbl}>Marge potentielle (Ar)</Text>
        </View>
      </ScrollView>

      {/* Search + add */}
      <View style={s.topRow}>
        <View style={[s.searchWrap, { flex: 1 }]}>
          <Text style={s.searchIcon}>🔍</Text>
          <TextInput
            style={s.searchInput}
            placeholder="Référence, désignation…"
            placeholderTextColor={C.textDim}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}><Text style={{ color: C.textDim }}>✕</Text></TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={s.addFab} onPress={openAdd}>
          <Text style={s.addFabText}>➕</Text>
        </TouchableOpacity>
      </View>

      {/* Filtres stock */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        style={{ marginBottom: 8 }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8, flexDirection: 'row' }}>
        {[
          { key: 'all', label: '📦 Tous' },
          { key: 'low', label: '⚠️ Faibles' },
          { key: 'ok',  label: '✅ En stock' },
        ].map(f => (
          <TouchableOpacity key={f.key}
            style={[s.chip, filterStock === f.key && s.chipActive]}
            onPress={() => setFilter(f.key)}>
            <Text style={[s.chipText, filterStock === f.key && s.chipTextActive]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
        {cats.map(cat => (
          <TouchableOpacity key={cat}
            style={[s.chip, catFilter === cat && s.chipCatActive]}
            onPress={() => setCatFilter(catFilter === cat ? '' : cat)}>
            <Text style={[s.chipText, catFilter === cat && s.chipTextActive]}>🏷️ {cat}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? (
        <View style={s.loadingBox}>
          <ActivityIndicator size="large" color={C.accent} />
          <Text style={s.loadingText}>Chargement…</Text>
        </View>
      ) : (
        <FlatList
        
          data={filtered}
          keyExtractor={item => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 140 }}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={s.emptyBox}>
              <Text style={s.emptyIcon}>📦</Text>
              <Text style={s.emptyText}>Aucun produit trouvé</Text>
              <TouchableOpacity onPress={openAdd}>
                <Text style={s.emptyLink}>Ajouter un produit →</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* Modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={s.modalOverlay}>
            <View style={s.modalBox}>
              <View style={s.modalHeader}>
                <Text style={s.modalTitle}>
                  {editTarget ? '✏️ Modifier le produit' : '➕ Nouveau produit'}
                </Text>
                <TouchableOpacity onPress={() => setModal(false)}>
                  <Text style={s.modalClose}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field label="Référence *" icon="🏷️" placeholder="P001" value={form.numProduit} onChangeText={v => setField('numProduit', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Catégorie" icon="📂" placeholder="Ex : Bureau" value={form.categorie} onChangeText={v => setField('categorie', v)} />
                  </View>
                </View>
                <Field label="Désignation *" icon="📝" placeholder="Nom du produit" value={form.design} onChangeText={v => setField('design', v)} />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field label="Prix achat (Ar)" icon="💸" placeholder="0" keyboardType="numeric" value={form.prix_achat} onChangeText={v => setField('prix_achat', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Prix vente (Ar) *" icon="💵" placeholder="0" keyboardType="numeric" value={form.prix_vente} onChangeText={v => setField('prix_vente', v)} />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Field label="Stock actuel" icon="📦" placeholder="0" keyboardType="numeric" value={form.stock} onChangeText={v => setField('stock', v)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Stock minimum" icon="⚠️" placeholder="5" keyboardType="numeric" value={form.stock_min} onChangeText={v => setField('stock_min', v)} />
                  </View>
                </View>

                {/* Aperçu marge */}
                {form.prix_achat && form.prix_vente ? (() => {
                  const m = parseFloat(form.prix_vente||0) - parseFloat(form.prix_achat||0);
                  const pct = parseFloat(form.prix_achat) > 0 ? ((m / parseFloat(form.prix_achat)) * 100).toFixed(1) : null;
                  return (
                    <View style={[s.previewBox, { borderColor: m >= 0 ? C.success : C.danger }]}>
                      <Text style={s.previewLabel}>Marge unitaire</Text>
                      <Text style={[s.previewValue, { color: m >= 0 ? C.success : C.danger }]}>
                        {m >= 0 ? '+' : ''}{fmt(m)} Ar {pct ? `(${pct}%)` : ''}
                      </Text>
                    </View>
                  );
                })() : null}

                <TouchableOpacity style={[s.btnPrimary, saving && { opacity: 0.6 }]} onPress={saveProduit} disabled={saving}>
                  {saving
                    ? <ActivityIndicator color={C.white} />
                    : <Text style={s.btnPrimaryText}>{editTarget ? '💾 Enregistrer' : '➕ Ajouter le produit'}</Text>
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
  wrap:            { flex: 1 },
  statsScroll:     { flexGrow: 0, marginTop: 10 },
  statsRow:        { paddingHorizontal: 16, gap: 10, flexDirection: 'row', paddingBottom: 12 },
  statCard:        { backgroundColor: C.surface, borderRadius: 12, padding: 12, borderLeftWidth: 4, borderWidth: 1, borderColor: C.border, minWidth: 130 },
  statVal:         { fontSize: 18, fontWeight: '800' },
  statLbl:         { color: C.textDim, fontSize: 10, marginTop: 2 },
  topRow:          { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10, marginBottom: 8 },
  searchWrap:      { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: C.border },
  searchIcon:      { fontSize: 15, marginRight: 8 },
  searchInput:     { flex: 1, color: C.text, fontSize: 14, paddingVertical: 12 },
  addFab:          { backgroundColor: C.accentDark, borderRadius: 12, padding: 12 },
  addFabText:      { color: C.white, fontWeight: '700', fontSize: 18 },
  chip:            { paddingHorizontal: 12, paddingVertical: 7, backgroundColor: C.surface, borderRadius: 20, borderWidth: 1, borderColor: C.border },
  chipActive:      { backgroundColor: C.accentDark, borderColor: C.accentDark },
  chipCatActive:   { backgroundColor: C.purple + '33', borderColor: C.purple },
  chipText:        { color: C.textMuted, fontSize: 12, fontWeight: '600' },
  chipTextActive:  { color: C.white },
  card:            { backgroundColor: C.surface, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1, borderColor: C.border },
  cardLeft:        { marginRight: 12, alignItems: 'center', gap: 4, minWidth: 50 },
  refBadge:        { backgroundColor: C.surfaceAlt, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: C.border },
  refText:         { color: C.accent, fontSize: 10, fontWeight: '700' },
  catText:         { color: C.textDim, fontSize: 9, textAlign: 'center' },
  cardBody:        { flex: 1 },
  cardDesign:      { color: C.text, fontWeight: '700', fontSize: 14, marginBottom: 6 },
  cardMeta:        { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 6 },
  metaPill:        { backgroundColor: C.surfaceAlt, color: C.textMuted, fontSize: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  stockRow:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stockQty:        { color: C.textMuted, fontSize: 12 },
  stockMin:        { color: C.textDim, fontSize: 10 },
  cardRight:       { flexDirection: 'column', gap: 6, marginLeft: 8 },
  iconBtn:         { backgroundColor: C.surfaceAlt, borderRadius: 8, padding: 7 },
  iconBtnDanger:   { backgroundColor: '#3b1f1f' },
  iconBtnTxt:      { fontSize: 13 },
  loadingBox:      { alignItems: 'center', paddingVertical: 60 },
  loadingText:     { color: C.textDim, marginTop: 12, fontSize: 14 },
  emptyBox:        { alignItems: 'center', paddingVertical: 60 },
  emptyIcon:       { fontSize: 48, marginBottom: 12 },
  emptyText:       { color: C.textDim, fontSize: 15, marginBottom: 8 },
  emptyLink:       { color: C.accent, fontWeight: '700', fontSize: 14 },
  fieldWrap:       { marginBottom: 12 },
  fieldLabel:      { color: C.textMuted, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input:           { backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 12, color: C.text, fontSize: 14 },
  inputFocused:    { borderColor: C.accent },
  previewBox:      { borderRadius: 10, padding: 14, marginBottom: 12, alignItems: 'center', borderWidth: 1, backgroundColor: C.surfaceAlt },
  previewLabel:    { color: C.textMuted, fontSize: 11, marginBottom: 4 },
  previewValue:    { fontSize: 20, fontWeight: '800' },
  modalOverlay:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalBox:        { backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, maxHeight: '92%' },
  modalHeader:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle:      { fontSize: 18, fontWeight: '800', color: C.text },
  modalClose:      { color: C.textDim, fontSize: 20 },
  btnPrimary:      { backgroundColor: C.accentDark, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 8 },
  btnPrimaryText:  { color: C.white, fontWeight: '700', fontSize: 15 },
  btnSecondary:    { backgroundColor: C.surfaceAlt, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 10 },
  btnSecondaryText:{ color: C.textMuted, fontWeight: '600', fontSize: 14 },
});
