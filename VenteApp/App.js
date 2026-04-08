import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  FlatList, Alert, StyleSheet, Modal, ScrollView,
  Animated, StatusBar, ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';

import { PieChart } from 'react-native-chart-kit';
import { Dimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import FacturationScreen from './FacturationScreen';
import ClientsScreen from './ClientsScreen';
import ProduitsScreen from './ProduitsScreen';

const API_URL    = 'http://192.168.137.28/api/ventes.php';
const screenWidth = Dimensions.get('window').width;

// ─── Palette ──────────────────────────────────────────────────────────────────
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
  text:       '#f1f5f9',
  textMuted:  '#94a3b8',
  textDim:    '#64748b',
  white:      '#ffffff',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt = (n) => parseInt(n || 0).toLocaleString('fr-FR');

const isSameDay = (d1, d2) =>
  d1.getFullYear() === d2.getFullYear() &&
  d1.getMonth()    === d2.getMonth()    &&
  d1.getDate()     === d2.getDate();

const isThisWeek = (date) => {
  const now   = new Date();
  const start = new Date(now); start.setDate(now.getDate() - now.getDay());
  const end   = new Date(start); end.setDate(start.getDate() + 6);
  return date >= start && date <= end;
};

const isThisMonth = (date) => {
  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
};

const DATE_FILTERS = [
  { key: 'all',   label: 'Tout' },
  { key: 'today', label: "Aujourd'hui" },
  { key: 'week',  label: 'Cette semaine' },
  { key: 'month', label: 'Ce mois' },
];

const SORT_OPTIONS = [
  { key: 'date_desc',    label: '📅 Plus récent' },
  { key: 'date_asc',     label: '📅 Plus ancien' },
  { key: 'montant_desc', label: '💰 Montant ↓' },
  { key: 'montant_asc',  label: '💰 Montant ↑' },
  { key: 'design_asc',   label: '🔤 A → Z' },
];


// ─── Sub-components ───────────────────────────────────────────────────────────
function AnimatedRow({ children, index }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 300, delay: index * 50, useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View style={{
      opacity: anim,
      transform: [{ translateY: anim.interpolate({ inputRange: [0,1], outputRange: [16,0] }) }]
    }}>
      {children}
    </Animated.View>
  );
}

function StatCard({ label, value, color, icon }) {
  return (
    <View style={[styles.statCard, { borderLeftColor: color }]}>
      <Text style={styles.statIcon}>{icon}</Text>
      <View>
        <Text style={[styles.statValue, { color }]}>{value} Ar</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
    </View>
  );
}

function Field({ label, icon, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{icon}  {label}</Text>
      <TextInput
        style={[styles.input, focused && styles.inputFocused]}
        placeholderTextColor={C.textDim}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        {...props}
      />
    </View>
  );
}

function SearchBar({ value, onChange, resultCount }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.searchWrap}>
      <View style={[styles.searchBox, focused && styles.searchFocused]}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Rechercher par désignation, N° produit…"
          placeholderTextColor={C.textDim}
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
        {value.length > 0 && (
          <TouchableOpacity onPress={() => onChange('')} style={styles.clearBtn}>
            <Text style={styles.clearBtnText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>
      {value.length > 0 && (
        <Text style={styles.resultCount}>
          {resultCount} résultat{resultCount !== 1 ? 's' : ''}
        </Text>
      )}
    </View>
  );
}

function DateChips({ selected, onSelect }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
      {DATE_FILTERS.map(f => (
        <TouchableOpacity
          key={f.key}
          style={[styles.chip, selected === f.key && styles.chipActive]}
          onPress={() => onSelect(f.key)}
        >
          <Text style={[styles.chipText, selected === f.key && styles.chipTextActive]}>
            {f.label}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

function SortModal({ visible, current, onSelect, onClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <TouchableOpacity style={styles.sortOverlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.sortBox}>
          <Text style={styles.sortTitle}>Trier par</Text>
          {SORT_OPTIONS.map(opt => (
            <TouchableOpacity
              key={opt.key}
              style={styles.sortRow}
              onPress={() => { onSelect(opt.key); onClose(); }}
            >
              <Text style={[styles.sortLabel, current === opt.key && { color: C.accent }]}>
                {opt.label}
              </Text>
              {current === opt.key && <Text style={{ color: C.accent }}>✓</Text>}
            </TouchableOpacity>
          ))}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

function HistoryItem({ item, index }) {
  const date    = new Date(item.date);
  const isToday = isSameDay(date, new Date());
  const dotColor =
    item.type === 'add'    ? C.success :
    item.type === 'edit'   ? C.warn    : C.danger;
  return (
    <AnimatedRow index={index}>
      <View style={styles.histItem}>
        <View style={[styles.histDot, { backgroundColor: dotColor }]} />
        <View style={{ flex: 1 }}>
          <Text style={styles.histAction}>{item.label}</Text>
          <Text style={styles.histDate}>
            {isToday ? "Aujourd'hui" : date.toLocaleDateString('fr-FR')}
            {' · '}{date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
        {item.montant != null && (
          <Text style={[styles.histMontant, { color: item.type === 'delete' ? C.danger : C.success }]}>
            {item.type === 'delete' ? '-' : '+'}{fmt(item.montant)} Ar
          </Text>
        )}
      </View>
    </AnimatedRow>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [ventes, setVentes]         = useState([]);
  const [ventesHistory, setVentesHistory] = useState([]);
  const [loading, setLoading]       = useState(false);
  const [numProduit, setNumProduit] = useState('');
  const [design, setDesign]         = useState('');
  const [prix, setPrix]             = useState('');
  const [quantite, setQuantite]     = useState('');
  const [modalVisible, setModal]    = useState(false);
  const [selected, setSelected]     = useState(null);

  const [tab, setTab]               = useState('list');
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const showToast = (message, type = 'success') => {
  setToast({ visible: true, message, type });

  setTimeout(() => {
    setToast({ visible: false, message: '', type: 'success' });
  }, 2500);
};

  // Search & Filter
  const [searchQuery, setSearchQuery]         = useState('');
  const [dateFilter, setDateFilter]           = useState('all');
  const [sortKey, setSortKey]                 = useState('date_desc');
  const [showSort, setShowSort]               = useState(false);
  const [priceMin, setPriceMin]               = useState('');
  const [priceMax, setPriceMax]               = useState('');
  const [showPriceFilter, setShowPriceFilter] = useState(false);

  // Historique des factures (partagé avec FacturationScreen)
  const [facturesHistory, setFacturesHistory] = useState([]);

  // produit & clients pour le formulaire ajout
  const [produits, setProduits]               = useState([]);
  const [clients, setClients]                 = useState([]);
  const [selectedProduit, setSelectedProduit] = useState(null);
  const [selectedClient, setSelectedClient]   = useState(null);
  const [addQuantite, setAddQuantite]         = useState('1');
  const [showProduitPicker, setShowProduitPicker] = useState(false);
  const [showClientPicker, setShowClientPicker]   = useState(false);
  const [searchProduitModal, setSearchProduitModal] = useState('');
  const [searchClientModal, setSearchClientModal]   = useState('');
  const [addSaving, setAddSaving]             = useState(false);

  const fetchProduits = async () => {
    try {
      const res  = await fetch('http://192.168.137.28/api/produits.php');
      const data = await res.json();
      setProduits(data);
    } catch (e) { console.log(e); }
  };

  const fetchClients = async () => {
    try {
      const res  = await fetch('http://192.168.137.28/api/clients.php');
      const data = await res.json();
      setClients(data);
    } catch (e) { console.log(e); }
  };

  useEffect(() => {
    fetchVentes();
    fetchProduits();
    fetchClients();
    loadFacturesHistory();
    loadVentesHistory();
  }, []);
const addToHistory = (type, label, montant = 0) => {
  const newEntry = {
    type, // add | edit | delete
    label,
    montant,
    date: new Date().toISOString(),
  };

  const updated = [newEntry, ...ventesHistory].slice(0, 100);
  setVentesHistory(updated);
  saveVentesHistory(updated);
};
  const loadFacturesHistory = async () => {
    try {
      const raw = await AsyncStorage.getItem('factures_history_v2');
      if (raw) setFacturesHistory(JSON.parse(raw));
    } catch (_) {}
  };

  const loadVentesHistory = async () => {
    try {
      const raw = await AsyncStorage.getItem('ventes_history');
      if (raw) setVentesHistory(JSON.parse(raw));
    } catch (_) {}
  };
const saveVentesHistory = async (data) => {
  try {
    await AsyncStorage.setItem('ventes_history', JSON.stringify(data));
  } catch (e) {}
};
  const fetchVentes = async () => {
    setLoading(true);
    try {
      const res  = await fetch(API_URL);
      const data = await res.json();
      setVentes(data);
    } catch (e) {
      Alert.alert('Erreur réseau', e.message);
    } finally {
      setLoading(false);
    }
  };

const ajouterVente = async () => {
  if (!selectedProduit) {
    Alert.alert('Produit requis', 'Veuillez sélectionner un produit.');
    return;
  }
  const qte = parseInt(addQuantite) || 0;
  if (qte <= 0) {
    Alert.alert('Quantité invalide', 'La quantité doit être supérieure à 0.');
    return;
  }
  if (qte > parseInt(selectedProduit.stock)) {
    Alert.alert('Stock insuffisant', `Stock disponible : ${selectedProduit.stock}`);
    return;
  }
  setAddSaving(true);
  try {
    const body = {
      numProduit: selectedProduit.numProduit,
      design:     selectedProduit.design,
      prix:       parseFloat(selectedProduit.prix_vente),
      quantite:   qte,
      produit_id: selectedProduit.id,
    };
    if (selectedClient) body.numClient = selectedClient.id;
    await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }); 
    setSelectedProduit(null);
    setSelectedClient(null);
    setAddQuantite('1');
    setTab('list');
    fetchVentes();
    fetchProduits();
  showToast('✅ Vente ajoutée avec succès');
 
  } catch (e) {
    Alert.alert('Erreur', e.message);
    showToast('❌ Erreur lors de l’ajout', 'error');
  } finally {
    setAddSaving(false);
  }
};

const modifierVente = async () => {
  try {
    await fetch(API_URL, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: selected.id,
        numProduit,
        design,
        prix: parseFloat(prix),
        quantite: parseInt(quantite),
        produit_id: selected.produit_id 
      }),
    });

    setModal(false);
    viderChamps();
    setSelectedProduit(null);
    fetchVentes();
    fetchProduits(); 
      showToast('✅ Vente modifiée avec succès');
      
  } catch (e) {
    Alert.alert('Erreur modification', e.message);
    showToast('❌ Erreur lors de la modification', 'error');
  }
};

  const supprimerVente = (id, nom, montant) => {
    Alert.alert('Confirmer', `Supprimer "${nom}" ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer', style: 'destructive',
        onPress: async () => {
          try {
            await fetch(API_URL, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
            fetchVentes();
            showToast('✅ Vente supprimée avec succès');
           
          } catch (e) { Alert.alert('Erreur', e.message); }
        },
      },
    ]);
  };

  const ouvrirModif = (item) => {
    setSelected(item);
    setNumProduit(item.numProduit); setDesign(item.design);
    setPrix(String(item.prix)); setQuantite(String(item.quantite));
    setModal(true);
  };

  const viderChamps = () => { setNumProduit(''); setDesign(''); setPrix(''); setQuantite(''); };

  const filteredVentes = useMemo(() => {
    let list = [...ventes];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(v =>
        v.design?.toLowerCase().includes(q) ||
        v.numProduit?.toLowerCase().includes(q) ||
        String(v.prix).includes(q)
      );
    }
    if (dateFilter !== 'all') {
      list = list.filter(v => {
        if (!v.created_at) return true;
        const d = new Date(v.created_at);
        if (dateFilter === 'today') return isSameDay(d, new Date());
        if (dateFilter === 'week')  return isThisWeek(d);
        if (dateFilter === 'month') return isThisMonth(d);
        return true;
      });
    }
    const min = priceMin !== '' ? parseFloat(priceMin) : null;
    const max = priceMax !== '' ? parseFloat(priceMax) : null;
    if (min !== null) list = list.filter(v => parseFloat(v.prix) * parseInt(v.quantite) >= min);
    if (max !== null) list = list.filter(v => parseFloat(v.prix) * parseInt(v.quantite) <= max);
    list.sort((a, b) => {
      const mA = parseFloat(a.prix) * parseInt(a.quantite);
      const mB = parseFloat(b.prix) * parseInt(b.quantite);
      const dateA = a.created_at ? Date.parse(a.created_at.replace(' ', 'T')) : 0;
      const dateB = b.created_at ? Date.parse(b.created_at.replace(' ', 'T')) : 0;
      if (sortKey === 'montant_desc') return mB - mA;
      if (sortKey === 'montant_asc')  return mA - mB;
      if (sortKey === 'design_asc')   return a.design?.localeCompare(b.design);
      if (sortKey === 'date_asc') return dateA - dateB;
      return dateB - dateA;
    });
    return list;
  }, [ventes, searchQuery, dateFilter, sortKey, priceMin, priceMax]);

  const montants = filteredVentes.map(v => parseFloat(v.prix) * parseInt(v.quantite));
  const total    = montants.reduce((a, b) => a + b, 0);
  const minimal  = montants.length ? Math.min(...montants) : 0;
  const maximal  = montants.length ? Math.max(...montants) : 0;

  const chartData = [
    { name: 'Min',   value: minimal || 1, color: C.success, legendFontColor: C.textMuted, legendFontSize: 11 },
    { name: 'Max',   value: maximal || 1, color: C.danger,  legendFontColor: C.textMuted, legendFontSize: 11 },
    { name: 'Total', value: total   || 1, color: C.accent,  legendFontColor: C.textMuted, legendFontSize: 11 },
  ];

  const activeFiltersCount = [
    searchQuery.trim() !== '',
    dateFilter !== 'all',
    priceMin !== '' || priceMax !== '',
  ].filter(Boolean).length;

  const renderItem = ({ item, index }) => {
    const montant = parseFloat(item.prix) * parseInt(item.quantite);
    const DesignText = () => {
      if (!searchQuery) return <Text style={styles.cardDesign}>{item.design}</Text>;
      const text = item.design || '';
      const idx  = text.toLowerCase().indexOf(searchQuery.toLowerCase());
      if (idx === -1) return <Text style={styles.cardDesign}>{text}</Text>;
      return (
        <Text style={styles.cardDesign}>
          {text.slice(0, idx)}
          <Text style={styles.highlight}>{text.slice(idx, idx + searchQuery.length)}</Text>
          {text.slice(idx + searchQuery.length)}
        </Text>
      );
    };
    return (
      <AnimatedRow index={index}>
        <View style={styles.card}>
          <View style={styles.cardLeft}>
            <View style={styles.numBadge}>
              <Text style={styles.numBadgeText}>#{item.numProduit}</Text>
            </View>
            {item.created_at && (
              <Text style={styles.cardDate}>
                {new Date(item.created_at).toLocaleDateString('fr-FR', { day:'2-digit', month:'short' })}
              </Text>
            )}
          </View>
          <View style={styles.cardBody}>
            <DesignText />
            <View style={styles.cardMeta}>
              <Text style={styles.metaPill}>💰 {fmt(item.prix)} Ar</Text>
              <Text style={styles.metaPill}>📦 Qté : {item.quantite}</Text>
            </View>
          </View>
          <View style={styles.cardRight}>
            <Text style={styles.montantValue}>{fmt(montant)}</Text>
            <Text style={styles.montantLabel}>Ar</Text>
            <View style={styles.cardActions}>
              <TouchableOpacity style={styles.iconBtn} onPress={() => ouvrirModif(item)}>
                <Text style={styles.iconBtnText}>✏️</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.iconBtn, styles.iconBtnDanger]} onPress={() => supprimerVente(item.id, item.design, montant)}>
                <Text style={styles.iconBtnText}>🗑️</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </AnimatedRow>
    );
  };

  // Tab definitions — 7 onglets
  const   BOTTOM_TABS = [
    { key: 'list',    label: '📋 Ventes' },
    { key: 'stats',   label: '📊 Stats' },
    { key: 'clients', label: '👥 Clients' },
    { key: 'produits',label: '📦 Stocks' },
   
  ];

  const TOP_TABS = [
 { key: 'form',    label: '➕ Ajouter' },
  { key: 'facture', label: '🧾 Facture' },
 { key: 'history', label: '🕘 Journal' },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      {/* Header */}
      <View style={styles.headerBar}>
        <View>
          <Text style={styles.headerTitle}>
            {tab === 'clients'  ? '👥 Clients'      :
             tab === 'produits' ? '📦 Stocks'       :
             tab === 'facture'  ? '🧾 Facturation'  :
             tab === 'history'  ? '🕘 Journal'      :
             tab === 'stats'    ? '📊 Statistiques' :
             tab === 'form'     ? '➕ Nouvelle vente':
             'Gestion des Ventes'}
          </Text>
          <Text style={styles.headerSub}>
            {tab === 'list'
              ? `${filteredVentes.length} / ${ventes.length} produit${ventes.length !== 1 ? 's' : ''}`
              : tab === 'clients' || tab === 'produits' ? ' '
              : `${ventes.length} vente${ventes.length !== 1 ? 's' : ''}`}
          </Text>
        </View>
        {(tab === 'list' || tab === 'stats') && (
          <TouchableOpacity style={styles.refreshBtn} onPress={fetchVentes}>
            <Text style={{ fontSize: 18 }}>🔄</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Tabs */}
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: 0 }}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 6, gap: 6, flexDirection: 'row' }}>
          {TOP_TABS.map(t => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, tab === t.key && styles.tabActive]}
              onPress={() => setTab(t.key)}
            >
              <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* ══ CLIENTS ══ */}
      {tab === 'clients' && <ClientsScreen />}

      {/* ══ STOCKS / PRODUITS ══ */}
      {tab === 'produits' && <ProduitsScreen />}

      {/* All other tabs keep the ScrollView */}
      {tab !== 'clients' && tab !== 'produits' && (
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>

          {/* ══ LISTE ══ */}
          {tab === 'list' && (
            <View style={{ paddingHorizontal: 16, marginTop: 10 }}>

              <SearchBar value={searchQuery} onChange={setSearchQuery} resultCount={filteredVentes.length} />
              <View style={styles.filterRow}>
                <DateChips selected={dateFilter} onSelect={setDateFilter} />
                <TouchableOpacity
                  style={[styles.sortBtn, sortKey !== 'date_desc' && styles.sortBtnActive]}
                  onPress={() => setShowSort(true)}
                >
                  <Text style={styles.sortBtnText}>⇅</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                style={[styles.priceToggle, showPriceFilter && styles.priceToggleActive]}
                onPress={() => setShowPriceFilter(!showPriceFilter)}
              >
                <Text style={styles.priceToggleText}>
                  💵 Filtrer par montant
                  {(priceMin || priceMax) ? `  ·  ${priceMin||'0'} – ${priceMax||'∞'} Ar` : ''}
                </Text>
                <Text style={styles.priceToggleChevron}>{showPriceFilter ? '▲' : '▼'}</Text>
              </TouchableOpacity>
              {showPriceFilter && (
                <View style={styles.priceFilterBox}>
                  <View style={styles.priceInputRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Min (Ar)</Text>
                      <TextInput style={styles.priceInput} placeholder="0" placeholderTextColor={C.textDim}
                        keyboardType="numeric" value={priceMin} onChangeText={setPriceMin} />
                    </View>
                    <Text style={styles.priceSep}>—</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Max (Ar)</Text>
                      <TextInput style={styles.priceInput} placeholder="∞" placeholderTextColor={C.textDim}
                        keyboardType="numeric" value={priceMax} onChangeText={setPriceMax} />
                    </View>
                  </View>
                  {(priceMin || priceMax) && (
                    <TouchableOpacity onPress={() => { setPriceMin(''); setPriceMax(''); }}>
                      <Text style={styles.clearFilter}>✕ Effacer ce filtre</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
              {activeFiltersCount > 0 && (
                <TouchableOpacity style={styles.resetAllBtn}
                  onPress={() => { setSearchQuery(''); setDateFilter('all'); setPriceMin(''); setPriceMax(''); setSortKey('date_desc'); }}>
                  <Text style={styles.resetAllText}>✕ Réinitialiser tous les filtres ({activeFiltersCount})</Text>
                </TouchableOpacity>
              )}
              {loading ? (
                <View style={styles.loadingBox}>
                  <ActivityIndicator size="large" color={C.accent} />
                  <Text style={styles.loadingText}>Chargement…</Text>
                </View>
              ) : (
                <FlatList
                  data={filteredVentes}
                  keyExtractor={item => String(item.id)}
                  renderItem={renderItem}
                  scrollEnabled={false}
                  ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
                  ListEmptyComponent={
                    <View style={styles.emptyBox}>
                      <Text style={styles.emptyIcon}>{activeFiltersCount > 0 ? '🔍' : '🛒'}</Text>
                      <Text style={styles.emptyText}>
                        {activeFiltersCount > 0 ? 'Aucun résultat pour ces filtres' : 'Aucune vente enregistrée'}
                      </Text>
                      {activeFiltersCount === 0 && (
                        <TouchableOpacity onPress={() => setTab('form')}>
                          <Text style={styles.emptyLink}>Ajouter une vente →</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  }
                />
              )}
            </View>
          )}

          {/* ══ FORMULAIRE ══ */}
          {tab === 'form' && (
            <View style={styles.formCard}>
              <Text style={styles.formTitle}>➕ Nouvelle vente</Text>

              {/* Produit picker button */}
              <Text style={styles.fieldLabel}>📦 Produit *</Text>
              <TouchableOpacity
                style={[styles.pickerRowBtn, selectedProduit && styles.pickerRowBtnSelected]}
                onPress={() => { setSearchProduitModal(''); setShowProduitPicker(true); }}
                activeOpacity={0.8}
              >
                {selectedProduit ? (
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickerRowName}>{selectedProduit.design}</Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      <Text style={styles.pickerRowPill}>#{selectedProduit.numProduit}</Text>
                      <Text style={[styles.pickerRowPill, { color: selectedProduit.en_rupture ? C.danger : C.success }]}>
                        {selectedProduit.en_rupture ? '⚠️' : '✅'} Stock : {selectedProduit.stock}
                      </Text>
                      <Text style={styles.pickerRowPill}>💰 {fmt(selectedProduit.prix_vente)} Ar</Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.pickerRowPlaceholder}>Sélectionner un produit…</Text>
                )}
                <Text style={{ color: C.accent, fontSize: 18 }}>▼</Text>
              </TouchableOpacity>

              {/* Client picker button (optional) */}
              <Text style={[styles.fieldLabel, { marginTop: 14 }]}>👤 Client (optionnel)</Text>
              <TouchableOpacity
                style={[styles.pickerRowBtn, selectedClient && styles.pickerRowBtnSelected]}
                onPress={() => { setSearchClientModal(''); setShowClientPicker(true); }}
                activeOpacity={0.8}
              >
                {selectedClient ? (
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickerRowName}>{selectedClient.nom} {selectedClient.prenom}</Text>
                    {(selectedClient.telephone || selectedClient.email) && (
                      <Text style={styles.pickerRowSub}>{selectedClient.telephone || selectedClient.email}</Text>
                    )}
                  </View>
                ) : (
                  <Text style={styles.pickerRowPlaceholder}>Sélectionner un client…</Text>
                )}
                {selectedClient
                  ? <TouchableOpacity onPress={() => setSelectedClient(null)} style={{ padding: 4 }}>
                      <Text style={{ color: C.danger, fontSize: 16 }}>✕</Text>
                    </TouchableOpacity>
                  : <Text style={{ color: C.accent, fontSize: 18 }}>▼</Text>
                }
              </TouchableOpacity>

              {/* Quantité */}
              <Text style={[styles.fieldLabel, { marginTop: 14 }]}>📦 Quantité *</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <TouchableOpacity
                  style={styles.qteBtn}
                  onPress={() => setAddQuantite(q => String(Math.max(1, parseInt(q||1) - 1)))}
                >
                  <Text style={{ color: C.text, fontSize: 20, fontWeight: '700' }}>−</Text>
                </TouchableOpacity>
                <TextInput
                  style={[styles.input, { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '800' }]}
                  keyboardType="numeric"
                  value={addQuantite}
                  onChangeText={v => setAddQuantite(v.replace(/[^0-9]/g, '') || '1')}
                  placeholderTextColor={C.textDim}
                />
                <TouchableOpacity
                  style={styles.qteBtn}
                  onPress={() => setAddQuantite(q => {
                    const next = parseInt(q||1) + 1;
                    if (selectedProduit && next > parseInt(selectedProduit.stock)) return q;
                    return String(next);
                  })}
                >
                  <Text style={{ color: C.text, fontSize: 20, fontWeight: '700' }}>+</Text>
                </TouchableOpacity>
              </View>

              {/* Montant preview */}
              {selectedProduit && addQuantite ? (
                <View style={styles.previewBox}>
                  <Text style={styles.previewLabel}>Montant total</Text>
                  <Text style={styles.previewValue}>
                    {fmt(parseFloat(selectedProduit.prix_vente) * (parseInt(addQuantite)||0))} Ar
                  </Text>
                  <Text style={{ color: C.textDim, fontSize: 11, marginTop: 4 }}>
                    {addQuantite} × {fmt(selectedProduit.prix_vente)} Ar
                  </Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.btnPrimary, { marginTop: 16 }, addSaving && { opacity: 0.6 }]}
                onPress={ajouterVente}
                disabled={addSaving}
              >
                {addSaving
                  ? <ActivityIndicator color={C.white} />
                  : <Text style={styles.btnPrimaryText}>✅ Enregistrer la vente</Text>
                }
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnSecondary} onPress={() => {
                setSelectedProduit(null); setSelectedClient(null); setAddQuantite('1');
              }}>
                <Text style={styles.btnSecondaryText}>🔄 Réinitialiser</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ══ STATS ══ */}
          {tab === 'stats' && (
            <View style={{ padding: 16 }}>
              {activeFiltersCount > 0 && (
                <View style={styles.filterBanner}>
                  <Text style={styles.filterBannerText}>
                    📊 Stats sur {filteredVentes.length} produit{filteredVentes.length!==1?'s':''} filtrés
                  </Text>
                </View>
              )}
              <Text style={styles.sectionTitle}>Résumé financier</Text>
              <View style={styles.statsGrid}>
                <StatCard label="Montant minimal"  value={fmt(minimal)} color={C.success} icon="📉" />
                <StatCard label="Montant maximal"  value={fmt(maximal)} color={C.danger}  icon="📈" />
                <StatCard label="Total des ventes" value={fmt(total)}   color={C.accent}  icon="💼" />
              </View>
              <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Répartition</Text>
              {total > 0 ? (
                <View style={styles.chartBox}>
                  <PieChart data={chartData} width={screenWidth - 64} height={200}
                    chartConfig={{ color: (o=1) => `rgba(241,245,249,${o})` }}
                    accessor="value" backgroundColor="transparent" paddingLeft="15" absolute />
                </View>
              ) : (
                <View style={styles.emptyBox}><Text style={styles.emptyText}>Aucune donnée disponible</Text></View>
              )}
              <View style={{ marginTop: 16 }}>
                {[
                  { label: 'Nombre de désignation', val: filteredVentes.length },
                  { label: "Chiffre d'affaires", val: `${fmt(total)} Ar`, accent: true },
                ].map((r, i, arr) => (
                  <View key={i} style={[styles.summaryRow, i === arr.length-1 && { borderBottomWidth: 0 }]}>
                    <Text style={styles.summaryLabel}>{r.label}</Text>
                    <Text style={[styles.summaryValue, r.accent && { color: C.accent, fontSize: 18 }]}>{r.val}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* ══ FACTURATION ══ */}
          {tab === 'facture' && (
            <FacturationScreen
              showToast={(msg, type) => Alert.alert(type === 'error' ? 'Erreur' : 'Info', msg)}
              onVentesChanged={fetchVentes}
              onFacturesSaved={(hist) => setFacturesHistory(hist)}
            />
          )}

          {/* ══ JOURNAL — Historique des factures ══ */}
          {tab === 'history' && (
            <View style={{ padding: 16 }}>
              {/* Banner stats */}
              <View style={{ flexDirection: 'row', backgroundColor: C.surface, borderRadius: 14, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: C.border, gap: 12 }}>
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ color: C.accent, fontWeight: '800', fontSize: 22 }}>{facturesHistory.length}</Text>
                  <Text style={{ color: C.textDim, fontSize: 11, marginTop: 2 }}>Factures</Text>
                </View>
                <View style={{ width: 1, backgroundColor: C.border }} />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ color: C.success, fontWeight: '800', fontSize: 18 }}>
                    {fmt(facturesHistory.reduce((s, f) => s + (f.total || 0), 0))}
                  </Text>
                  <Text style={{ color: C.textDim, fontSize: 11, marginTop: 2 }}>Total Ar</Text>
                </View>
                <View style={{ width: 1, backgroundColor: C.border }} />
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ color: C.warn, fontWeight: '800', fontSize: 18 }}>
                    {facturesHistory.length > 0 ? fmt(facturesHistory.reduce((s, f) => s + (f.total || 0), 0) / facturesHistory.length) : '0'}
                  </Text>
                  <Text style={{ color: C.textDim, fontSize: 11, marginTop: 2 }}>Moy. Ar</Text>
                </View>
              </View>

              <View style={[styles.histHeader, { marginBottom: 12 }]}>
                <Text style={styles.sectionTitle}>📋 Factures émises</Text>
                {facturesHistory.length > 0 && (
                  <TouchableOpacity onPress={() => Alert.alert('Effacer', 'Vider tout le journal des factures ?', [
                    { text: 'Annuler', style: 'cancel' },
                    { text: 'Effacer', style: 'destructive', onPress: async () => {
                      setFacturesHistory([]);
                      try { await AsyncStorage.removeItem('factures_history_v2'); } catch (_) {}
                    }},
                  ])}>
                    <Text style={styles.histClear}>🗑️ Effacer</Text>
                  </TouchableOpacity>
                )}
              </View>

              {facturesHistory.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyIcon}>🧾</Text>
                  <Text style={styles.emptyText}>Aucune facture enregistrée</Text>
                  <TouchableOpacity onPress={() => setTab('facture')}>
                    <Text style={styles.emptyLink}>Créer une facture →</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                facturesHistory.map((item, i) => {
                  const col = ['#38bdf8','#34d399','#a78bfa','#fbbf24','#f87171'][i % 5];
                  const initials = item.client ? (item.client.nom?.[0] || '?').toUpperCase() : '?';
                  return (
                    <AnimatedRow key={i} index={i}>
                      <View style={[styles.histItem, { marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: col + '22', borderWidth: 2, borderColor: col, alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ color: col, fontWeight: '800', fontSize: 15 }}>{initials}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                            <Text style={{ color: C.accent, fontWeight: '800', fontSize: 13 }}>{item.numFacture}</Text>
                            <View style={{ backgroundColor: C.surfaceAlt, borderRadius: 20, paddingHorizontal: 7, paddingVertical: 2 }}>
                              <Text style={{ color: C.textDim, fontSize: 10 }}>{item.lignes?.length || 0} ligne{(item.lignes?.length || 0) > 1 ? 's' : ''}</Text>
                            </View>
                          </View>
                          <Text style={{ color: C.text, fontSize: 12, fontWeight: '600' }}>
                            {item.client ? `${item.client.nom} ${item.client.prenom || ''}`.trim() : 'Client inconnu'}
                          </Text>
                          <Text style={{ color: C.textDim, fontSize: 10, marginTop: 1 }}>📅 {item.date}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={{ color: C.success, fontWeight: '900', fontSize: 15 }}>{fmt(item.total)}</Text>
                          <Text style={{ color: C.textDim, fontSize: 10 }}>Ar</Text>
                        </View>
                      </View>
                    </AnimatedRow>
                  );
                })
              )}
               {ventesHistory.length === 0 ? (
  <View style={styles.emptyBox}>
    <Text style={styles.emptyText}>Aucune activité</Text>
  </View>
) : (
  ventesHistory.map((item, index) => (
    <View key={index} style={styles.historyCard}>
      
      {/* Header */}
      <View style={styles.historyHeader}>
        <Text style={styles.historyTitle}>
          {item.label}
        </Text>

        <Text style={[
          styles.badge,
          item.type === 'add' && styles.badgeAdd,
          item.type === 'edit' && styles.badgeEdit,
          item.type === 'delete' && styles.badgeDelete,
        ]}>
          {item.type === 'add' && 'Ajout'}
          {item.type === 'edit' && 'Modification'}
          {item.type === 'delete' && 'Suppression'}
        </Text>
      </View>

      {/* Body */}
      <Text style={styles.historyDate}>
        {new Date(item.date).toLocaleString()}
      </Text>

      {item.montant > 0 && (
        <Text style={styles.historyAmount}>
          💰 {item.montant} Ar
        </Text>
      )}
    </View>
  ))
)}
            </View>
          )}
          
          

        </ScrollView>
      )}

      {/* Sort Modal */}
      <SortModal visible={showSort} current={sortKey} onSelect={setSortKey} onClose={() => setShowSort(false)} />

      {/* ── Produit Picker Modal ─────────────────────────────── */}
      <Modal visible={showProduitPicker} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>📦 Choisir un produit</Text>
              <TouchableOpacity onPress={() => setShowProduitPicker(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.input, { marginBottom: 12 }]}
              placeholder="Rechercher…"
              placeholderTextColor={C.textDim}
              value={searchProduitModal}
              onChangeText={setSearchProduitModal}
              autoFocus
            />
            <ScrollView showsVerticalScrollIndicator={false}>
              {produits
                .filter(p => !searchProduitModal.trim() ||
                  p.design.toLowerCase().includes(searchProduitModal.toLowerCase()) ||
                  p.numProduit.toLowerCase().includes(searchProduitModal.toLowerCase()))
                .map(p => (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.pickerItem, selectedProduit?.id === p.id && styles.pickerItemActive]}
                    onPress={() => { setSelectedProduit(p); setAddQuantite('1'); setShowProduitPicker(false); }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: C.text, fontWeight: '700', fontSize: 14 }}>{p.design}</Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                        <Text style={styles.pickerRowPill}>#{p.numProduit}</Text>
                        <Text style={[styles.pickerRowPill, { color: p.en_rupture ? C.danger : C.success }]}>
                          Stock : {p.stock}
                        </Text>
                      </View>
                    </View>
                    <Text style={{ color: C.success, fontWeight: '800', fontSize: 14 }}>{fmt(p.prix_vente)} Ar</Text>
                  </TouchableOpacity>
                ))
              }
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ── Client Picker Modal ──────────────────────────────── */}
      <Modal visible={showClientPicker} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>👤 Choisir un client</Text>
              <TouchableOpacity onPress={() => setShowClientPicker(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.input, { marginBottom: 12 }]}
              placeholder="Rechercher nom, tél…"
              placeholderTextColor={C.textDim}
              value={searchClientModal}
              onChangeText={setSearchClientModal}
              autoFocus
            />
            <ScrollView showsVerticalScrollIndicator={false}>
              {clients
                .filter(c => !searchClientModal.trim() ||
                  `${c.nom} ${c.prenom}`.toLowerCase().includes(searchClientModal.toLowerCase()) ||
                  (c.telephone||'').includes(searchClientModal))
                .map(c => {
                  const col = ['#38bdf8','#34d399','#a78bfa','#fbbf24','#f87171'][c.id % 5];
                  const initials = `${(c.nom||'?')[0]}${(c.prenom||'')[0]||''}`.toUpperCase();
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.pickerItem, selectedClient?.id === c.id && styles.pickerItemActive]}
                      onPress={() => { setSelectedClient(c); setShowClientPicker(false); }}
                    >
                      <View style={[styles.avatar, { backgroundColor: col + '22', borderColor: col, marginRight: 12, width: 36, height: 36, borderRadius: 18 }]}>
                        <Text style={[styles.avatarText, { color: col, fontSize: 13 }]}>{initials}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: C.text, fontWeight: '700', fontSize: 14 }}>{c.nom} {c.prenom}</Text>
                        {c.telephone ? <Text style={{ color: C.textDim, fontSize: 11 }}>📞 {c.telephone}</Text> : null}
                      </View>
                      {selectedClient?.id === c.id && <Text style={{ color: C.accent }}>✓</Text>}
                    </TouchableOpacity>
                  );
                })
              }
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modification Modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>✏️ Modifier la vente</Text>
              <TouchableOpacity onPress={() => { setModal(false); viderChamps(); }}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView>
              <Field label="N° Produit" icon="🏷️" value={numProduit} onChangeText={setNumProduit} />
              <Field label="Désignation" icon="📝" value={design} onChangeText={setDesign} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Field label="Prix (Ar)" icon="💵" keyboardType="numeric" value={prix} onChangeText={setPrix} />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Quantité" icon="📦" keyboardType="numeric" value={quantite} onChangeText={setQuantite} />
                </View>
              </View>
              {prix && quantite ? (
                <View style={styles.previewBox}>
                  <Text style={styles.previewLabel}>Nouveau montant</Text>
                  <Text style={styles.previewValue}>{fmt(parseFloat(prix||0)*parseInt(quantite||0))} Ar</Text>
                </View>
              ) : null}
              <TouchableOpacity style={styles.btnPrimary} onPress={modifierVente}>
                <Text style={styles.btnPrimaryText}>💾 Enregistrer</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnSecondary} onPress={() => { setModal(false); viderChamps(); }}>
                <Text style={styles.btnSecondaryText}>Annuler</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
        <View
  style={{
    position: 'absolute',
    top: 60,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 9999,
    elevation: 9999,
  }}
>
  {toast.visible && (
    <View style={{
      backgroundColor: toast.type === 'error' ? '#f87171' : '#34d399',
      padding: 14,
      borderRadius: 10,
      minWidth: 200,
      alignItems: 'center'
    }}>
      <Text style={{ color: 'white', fontWeight: 'bold' }}>
        {toast.message}
      </Text>
    </View>
  )}
</View>
<View style={styles.bottomBar}>
  {BOTTOM_TABS.map(t => {
    const isActive = tab === t.key;

    const icons = {
      list: 'receipt-long',
      stats: 'bar-chart',
      clients: 'people',
      produits: 'inventory',
    };

    return (
      <TouchableOpacity
        key={t.key}
        style={styles.bottomItem}
        onPress={() => setTab(t.key)}
        activeOpacity={0.8}
      >
        <View style={[
          styles.iconContainer,
          isActive && styles.iconContainerActive
        ]}>
          <MaterialIcons
            name={icons[t.key]}
            size={22}
            color={isActive ? '#0f172a' : '#94a3b8'}
          />
        </View>

        <Text style={[
          styles.bottomLabel,
          isActive && styles.bottomLabelActive
        ]}>
          {t.key === 'list' ? 'Ventes' :
           t.key === 'stats' ? 'Stats' :
           t.key === 'clients' ? 'Clients' :
           'Stocks'}
        </Text>
      </TouchableOpacity>
    );
  })}
</View>

    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: C.bg },
  headerBar:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14 },
  headerTitle:      { fontSize: 22, fontWeight: '800', color: C.text, letterSpacing: 0.3 },
  headerSub:        { fontSize: 12, color: C.textDim, marginTop: 2 },
  refreshBtn:       { backgroundColor: C.surface, borderRadius: 10, padding: 10 },
  tab:              { paddingVertical: 8, paddingHorizontal: 14, alignItems: 'center', borderRadius: 20, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  tabActive:        { backgroundColor: C.accentDark },
  tabText:          { color: C.textDim, fontSize: 11, fontWeight: '600' },
  tabTextActive:    { color: C.white, fontWeight: '700' },
  searchWrap:       { marginBottom: 10 },
  searchBox:        { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: C.border },
  searchFocused:    { borderColor: C.accent },
  searchIcon:       { fontSize: 16, marginRight: 8 },
  searchInput:      { flex: 1, color: C.text, fontSize: 14, paddingVertical: 12 },
  clearBtn:         { padding: 6 },
  clearBtnText:     { color: C.textDim, fontSize: 14 },
  resultCount:      { color: C.textMuted, fontSize: 11, marginTop: 6, marginLeft: 4 },
  filterRow:        { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  chipsScroll:      { flex: 1 },
  chip:             { paddingHorizontal: 14, paddingVertical: 7, backgroundColor: C.surface, borderRadius: 20, borderWidth: 1, borderColor: C.border, marginRight: 8 },
  chipActive:       { backgroundColor: C.accentDark, borderColor: C.accentDark },
  chipText:         { color: C.textMuted, fontSize: 12, fontWeight: '600' },
  chipTextActive:   { color: C.white },
  sortBtn:          { backgroundColor: C.surface, borderRadius: 10, padding: 9, borderWidth: 1, borderColor: C.border },
  sortBtnActive:    { borderColor: C.accent },
  sortBtnText:      { color: C.textMuted, fontSize: 16, fontWeight: '700' },
  sortOverlay:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 40 },
  sortBox:          { backgroundColor: C.surface, borderRadius: 16, padding: 16 },
  sortTitle:        { color: C.text, fontWeight: '700', fontSize: 16, marginBottom: 12 },
  sortRow:          { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: C.border, flexDirection: 'row', justifyContent: 'space-between' },
  sortLabel:        { color: C.textMuted, fontSize: 14 },
  priceToggle:      { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: C.surface, borderRadius: 10, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: C.border },
  priceToggleActive:{ borderColor: C.warn },
  priceToggleText:  { color: C.textMuted, fontSize: 13 },
  priceToggleChevron:{ color: C.textDim },
  priceFilterBox:   { backgroundColor: C.surfaceAlt, borderRadius: 10, padding: 14, marginBottom: 10 },
  priceInputRow:    { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  priceInput:       { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 10, color: C.text, fontSize: 14 },
  priceSep:         { color: C.textDim, marginBottom: 12, fontSize: 18 },
  clearFilter:      { color: C.danger, fontSize: 12, marginTop: 10, textAlign: 'center' },
  resetAllBtn:      { backgroundColor: '#2d1f1f', borderRadius: 8, padding: 10, alignItems: 'center', marginBottom: 10 },
  resetAllText:     { color: C.danger, fontSize: 12, fontWeight: '600' },
  filterBanner:     { backgroundColor: C.surfaceAlt, borderRadius: 8, padding: 10, marginBottom: 14, borderLeftWidth: 3, borderLeftColor: C.accent },
  filterBannerText: { color: C.textMuted, fontSize: 12 },
  card:             { backgroundColor: C.surface, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.border },
  cardLeft:         { marginRight: 12, alignItems: 'center', gap: 6 },
  numBadge:         { backgroundColor: C.surfaceAlt, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: C.border },
  numBadgeText:     { color: C.accent, fontSize: 11, fontWeight: '700' },
  cardDate:         { color: C.textDim, fontSize: 9, textAlign: 'center' },
  cardBody:         { flex: 1 },
  cardDesign:       { color: C.text, fontWeight: '700', fontSize: 14, marginBottom: 6 },
  highlight:        { backgroundColor: '#fbbf2433', color: C.warn, fontWeight: '800' },
  cardMeta:         { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  metaPill:         { backgroundColor: C.surfaceAlt, color: C.textMuted, fontSize: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  cardRight:        { alignItems: 'center', marginLeft: 10 },
  montantValue:     { color: C.success, fontWeight: '800', fontSize: 15 },
  montantLabel:     { color: C.textDim, fontSize: 10, marginBottom: 6 },
  cardActions:      { flexDirection: 'row', gap: 6 },
  iconBtn:          { backgroundColor: C.surfaceAlt, borderRadius: 8, padding: 6 },
  iconBtnDanger:    { backgroundColor: '#3b1f1f' },
  iconBtnText:      { fontSize: 13 },
  loadingBox:       { alignItems: 'center', paddingVertical: 60 },
  loadingText:      { color: C.textDim, marginTop: 12, fontSize: 14 },
  emptyBox:         { alignItems: 'center', paddingVertical: 60 },
  emptyIcon:        { fontSize: 48, marginBottom: 12 },
  emptyText:        { color: C.textDim, fontSize: 15, marginBottom: 8 },
  emptyLink:        { color: C.accent, fontWeight: '700', fontSize: 14 },
  formCard:         { margin: 16, backgroundColor: C.surface, borderRadius: 16, padding: 20 },
  formTitle:        { fontSize: 18, fontWeight: '700', color: C.text, marginBottom: 16 },
  fieldWrap:        { marginBottom: 14 },
  fieldLabel:       { color: C.textMuted, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input:            { backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 12, color: C.text, fontSize: 14 },
  inputFocused:     { borderColor: C.accent },
  previewBox:       { backgroundColor: C.surfaceAlt, borderRadius: 10, padding: 14, marginBottom: 16, alignItems: 'center', borderWidth: 1, borderColor: C.accent },
  previewLabel:     { color: C.textMuted, fontSize: 11, marginBottom: 4 },
  previewValue:     { color: C.accent, fontSize: 22, fontWeight: '800' },
  btnPrimary:       { backgroundColor: C.accentDark, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 4 },
  btnPrimaryText:   { color: C.white, fontWeight: '700', fontSize: 15 },
  btnSecondary:     { backgroundColor: C.surfaceAlt, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 10 },
  btnSecondaryText: { color: C.textMuted, fontWeight: '600', fontSize: 14 },
  sectionTitle:     { color: C.text, fontWeight: '800', fontSize: 16, marginBottom: 14 },
  statsGrid:        { gap: 10 },
  statCard:         { backgroundColor: C.surface, borderRadius: 12, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, borderLeftWidth: 4, borderWidth: 1, borderColor: C.border },
  statIcon:         { fontSize: 26 },
  statValue:        { fontSize: 20, fontWeight: '800' },
  statLabel:        { color: C.textDim, fontSize: 11, marginTop: 2 },
  chartBox:         { backgroundColor: C.surface, borderRadius: 14, padding: 12, marginTop: 4, borderWidth: 1, borderColor: C.border, alignItems: 'center' },
  summaryRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.border },
  summaryLabel:     { color: C.textMuted, fontSize: 14 },
  summaryValue:     { color: C.text, fontWeight: '700', fontSize: 15 },
  histHeader:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  histClear:        { color: C.danger, fontSize: 13 },
  histItem:         { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 12, padding: 14, marginBottom: 8, gap: 12, borderWidth: 1, borderColor: C.border },
  histDot:          { width: 10, height: 10, borderRadius: 5 },
  histAction:       { color: C.text, fontSize: 13, fontWeight: '600' },
  histDate:         { color: C.textDim, fontSize: 11, marginTop: 2 },
  histMontant:      { fontWeight: '700', fontSize: 13 },
  modalOverlay:     { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalBox:         { backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, maxHeight: '90%' },
  modalHeader:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle:       { fontSize: 18, fontWeight: '800', color: C.text },
  modalClose:       { color: C.textDim, fontSize: 20 },
  pickerRowBtn:         { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surfaceAlt, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 2 },
  pickerRowBtnSelected: { borderColor: C.accent },
  pickerRowName:        { color: C.text, fontWeight: '700', fontSize: 14 },
  pickerRowSub:         { color: C.textDim, fontSize: 11, marginTop: 2 },
  pickerRowPlaceholder: { color: C.textDim, flex: 1, fontSize: 14 },
  pickerRowPill:        { backgroundColor: C.surface, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2, fontSize: 11, color: C.textMuted },
  pickerItem:           { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.border },
  pickerItemActive:     { backgroundColor: C.accentDark + '22' },
  avatar:               { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  avatarText:           { fontWeight: '800' },
  qteBtn:               { backgroundColor: C.surfaceAlt, borderRadius: 12, width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.border },
  toast: {position: 'absolute',top: 60,left: 20,right: 20,padding: 14,borderRadius: 10,backgroundColor: C.success,alignItems: 'center',zIndex: 9999, elevation: 9999},
  toastText: {color: C.white,fontWeight: '700',fontSize: 14},
 bottomBar: {
  position: 'absolute',
  bottom: 0,
  left: 0,
  right: 0,
  height: 80,
  flexDirection: 'row',
  backgroundColor: '#0f172a',
  borderTopLeftRadius: 20,
  borderTopRightRadius: 20,
  justifyContent: 'space-around',
  alignItems: 'center',
  paddingBottom: 10,
},

bottomItem: {
  alignItems: 'center',
  justifyContent: 'center',
},

iconContainer: {
  padding: 10,
  borderRadius: 14,
},

iconContainerActive: {
  backgroundColor: '#38bdf8',
},

bottomLabel: {
  fontSize: 11,
  color: '#64748b',
  marginTop: 4,
},

bottomLabelActive: {
  color: '#38bdf8',
  fontWeight: '700',
},
historyCard: {
  backgroundColor: C.surface,
  padding: 14,
  borderRadius: 12,
  marginBottom: 10,
  borderWidth: 1,
  borderColor: C.border,
},

historyHeader: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
},

historyTitle: {
  fontWeight: 'bold',
  fontSize: 14,
  color: C.text,
  flex: 1,
  marginRight: 10,
},

historyDate: {
  fontSize: 12,
  color: C.textDim,
  marginTop: 6,
},

historyAmount: {
  marginTop: 6,
  fontWeight: 'bold',
  color: C.accent,
},

badge: {
  paddingVertical: 4,
  paddingHorizontal: 8,
  borderRadius: 8,
  fontSize: 11,
  overflow: 'hidden',
  color: 'white',
},

badgeAdd: {
  backgroundColor: '#22c55e',
},

badgeEdit: {
  backgroundColor: '#f59e0b',
},

badgeDelete: {
  backgroundColor: '#ef4444',
},
});