import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  Modal, FlatList, Alert, StyleSheet, ActivityIndicator,
  Animated, Share, Dimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE    = 'http://192.168.137.28/api';
const API_CLIENTS = `${API_BASE}/clients.php`;
const API_PRODUITS= `${API_BASE}/produits.php`;
const API_VENTES  = `${API_BASE}/ventes.php`;
const HIST_KEY    = 'factures_history_v2';
const { width: SW } = Dimensions.get('window');

// ─── Palette ─────────────────────────────────────────────────────────────────
const C = {
  bg:           '#070d1a',
  surface:      '#111827',
  surfaceAlt:   '#1a2438',
  surfaceHover: '#1f2d42',
  border:       '#1e3a5f',
  borderLight:  '#2a4a6e',
  accent:       '#38bdf8',
  accentDark:   '#0369a1',
  accentGlow:   '#38bdf820',
  success:      '#34d399',
  successGlow:  '#34d39920',
  danger:       '#f87171',
  dangerGlow:   '#f8717120',
  warn:         '#fbbf24',
  warnGlow:     '#fbbf2420',
  purple:       '#a78bfa',
  purpleGlow:   '#a78bfa20',
  text:         '#f1f5f9',
  textMuted:    '#94a3b8',
  textDim:      '#4a5568',
  white:        '#ffffff',
  invoice:      '#fefce8',
  invoiceBorder:'#92400e',
};

const fmt      = (n) => parseFloat(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const pad      = (n, len = 4) => String(n).padStart(len, '0');
const today    = () => new Date().toLocaleDateString('fr-FR');
const genNumFact = () => `FAC-${new Date().getFullYear()}${pad(Math.floor(Math.random() * 9999))}`;

// ─── Nombre en lettres (Ariary) ───────────────────────────────────────────────
const ONES = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
  'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];

function centainesStr(n) {
  if (n === 0) return '';
  let s = '';
  const c = Math.floor(n / 100);
  const r = n % 100;
  if (c > 0) s += (c === 1 ? '' : ONES[c] + ' ') + 'cent ';
  if (r < 20) { s += ONES[r] + ' '; }
  else {
    const t = Math.floor(r / 10), u = r % 10;
    s += TENS[t];
    if (t === 7 || t === 9) s += (u === 1 ? ' et ' : '-') + ONES[10 + u] + ' ';
    else if (u === 1 && t !== 8) s += ' et ' + ONES[u] + ' ';
    else if (u > 0) s += '-' + ONES[u] + ' ';
    else s += ' ';
  }
  return s.trim();
}

function nombreEnLettres(n) {
  const num = Math.round(n);
  if (num === 0) return 'zéro ariary';
  let reste = num, s = '';
  const millions = Math.floor(reste / 1000000); reste %= 1000000;
  const milliers = Math.floor(reste / 1000);    reste %= 1000;
  const centaines = reste;
  if (millions > 0) s += centainesStr(millions) + ' million' + (millions > 1 ? 's ' : ' ');
  if (milliers > 0) s += (milliers === 1 ? 'mille ' : centainesStr(milliers) + ' mille ');
  if (centaines > 0) s += centainesStr(centaines);
  return (s.trim() + ' ariary').replace(/\s+/g, ' ');
}

// ─── Ligne vide ───────────────────────────────────────────────────────────────
const EMPTY_LINE = () => ({
  key: Date.now() + Math.random(),
  designation: '',
  pu: '',
  quantite: '1',
  produit_id: null,   // ← important pour la décrémentation du stock
});

// ─── Picker Client ────────────────────────────────────────────────────────────
function ClientPicker({ clients, selected, onSelect, loading }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const filtered = clients.filter(c =>
    `${c.nom} ${c.prenom}`.toLowerCase().includes(search.toLowerCase()) ||
    (c.telephone || '').includes(search)
  );
  return (
    <>
      <TouchableOpacity style={styles.pickerBtn} onPress={() => setOpen(true)} activeOpacity={0.8}>
        {loading ? (
          <ActivityIndicator size="small" color={C.accent} />
        ) : selected ? (
          <View style={{ flex: 1 }}>
            <Text style={styles.pickerSelected}>{selected.nom} {selected.prenom}</Text>
            <Text style={styles.pickerSub}>{selected.telephone || selected.email || selected.adresse || 'Aucun contact'}</Text>
          </View>
        ) : (
          <Text style={styles.pickerPlaceholder}>Sélectionner un client…</Text>
        )}
        <View style={styles.pickerChevron}>
          <Text style={{ color: C.accent, fontSize: 14 }}>▼</Text>
        </View>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide">
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerModal}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>👤 Choisir un client</Text>
              <TouchableOpacity style={styles.closeBtn} onPress={() => { setOpen(false); setSearch(''); }}>
                <Text style={{ color: C.textMuted, fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.pickerSearch}
              placeholder="Rechercher…"
              placeholderTextColor={C.textDim}
              value={search}
              onChangeText={setSearch}
              autoFocus
            />
            <FlatList
              data={filtered}
              keyExtractor={item => String(item.id)}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.pickerItem, selected?.id === item.id && styles.pickerItemActive]}
                  onPress={() => { onSelect(item); setOpen(false); setSearch(''); }}
                >
                  <View style={styles.pickerItemAvatar}>
                    <Text style={styles.pickerItemAvatarText}>
                      {(item.nom?.[0] || '?').toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pickerItemName}>{item.nom} {item.prenom}</Text>
                    <Text style={styles.pickerItemSub}>{item.adresse || item.telephone || item.email || ''}</Text>
                  </View>
                  {selected?.id === item.id && <Text style={{ color: C.accent }}>✓</Text>}
                </TouchableOpacity>
              )}
              ListEmptyComponent={<Text style={{ color: C.textDim, textAlign: 'center', padding: 20 }}>Aucun client trouvé</Text>}
            />
            <TouchableOpacity style={styles.newClientBtn} onPress={() => { setOpen(false); Alert.alert('Info', "Ajoutez le client depuis l'onglet Clients puis revenez ici."); }}>
              <Text style={styles.newClientBtnText}>➕ Nouveau client</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

// ─── Picker Produit (pour une ligne) ─────────────────────────────────────────
function ProduitPicker({ produits, selected, onSelect, loading, lineIndex }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const filtered = (produits || []).filter(p => {
    const s = search.toLowerCase();
    return (
      (p.design || '').toLowerCase().includes(s) ||
      (p.numProduit || '').toLowerCase().includes(s)
    );
  });

  return (
    <>
      <TouchableOpacity 
        style={[styles.ligneInput, styles.ligneDesignation, selected && styles.ligneLinked]}
        onPress={() => setOpen(true)}
        activeOpacity={0.8}
      >
        {loading ? (
          <ActivityIndicator size="small" color={C.accent} />
        ) : selected ? (
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontWeight: '700', fontSize: 12 }}>
              {selected.design || ''}
            </Text>

            <View style={{ flexDirection: 'row', gap: 6, marginTop: 2 }}>
              <Text style={styles.pickerRowPill}>
                #{selected.numProduit || ''}
              </Text>

              <Text
                style={[
                  styles.pickerRowPill,
                  {
                    color:
                      parseInt(selected.stock || 0) <= 0
                        ? C.danger
                        : C.success,
                  },
                ]}
              >
                {parseInt(selected.stock || 0) <= 0 ? '⚠️' : '✅'} Stock :{' '}
                {selected.stock || 0}
              </Text>

              <Text style={styles.pickerRowPill}>
                💰 {fmt(selected.prix_vente || 0)} Ar
              </Text>
            </View>
          </View>
        ) : (
          <Text style={{ color: C.textDim, fontSize: 12 }}>
            Sélectionner un produit…
          </Text>
        )}

        <Text style={{ color: C.accent, fontSize: 16 }}>▼</Text>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide">
        <View style={styles.pickerOverlay}>
          <View style={styles.pickerModal}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>
                📦 Ligne {lineIndex + 1} - Choisir un produit
              </Text>

              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => {
                  setOpen(false);
                  setSearch('');
                }}
              >
                <Text style={{ color: C.textDim }}>✕</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.pickerSearch}
              placeholder="Rechercher produit…"
              placeholderTextColor={C.textDim}
              value={search}
              onChangeText={setSearch}
              autoFocus
            />

            <FlatList
              data={filtered}
              keyExtractor={(item) => String(item.id)}
              ListEmptyComponent={
                <Text
                  style={{
                    textAlign: 'center',
                    padding: 20,
                    color: C.textDim,
                  }}
                >
                  Aucun produit trouvé
                </Text>
              }
              renderItem={({ item }) => {
                const rupture = parseInt(item.stock || 0) <= 0;

                return (
                  <TouchableOpacity
                    style={[
                      styles.pickerItem,
                      selected?.id === item.id &&
                        styles.pickerItemActive,
                      rupture && { opacity: 0.5 },
                    ]}
                    disabled={rupture}
                    onPress={() => {
                      if (rupture) {
                        Alert.alert(
                          'Stock insuffisant',
                          `Stock disponible : ${item.stock || 0}`
                        );
                        return;
                      }

                      onSelect(item);
                      setOpen(false);
                      setSearch('');
                    }}
                  >
                    <View style={styles.pickerItemAvatar}>
                      <Text style={styles.pickerItemAvatarText}>
                        {(item.design || '?')[0].toUpperCase()}
                      </Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickerItemName}>
                        {item.design || ''}
                        {rupture && (
                          <Text style={{ color: C.danger }}>
                            {' '}
                            (Rupture)
                          </Text>
                        )}
                      </Text>

                      <Text style={styles.pickerItemSub}>
                        #{item.numProduit || ''} • Stock :{' '}
                        {item.stock || 0} • {fmt(item.prix_vente || 0)} Ar
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

// ─── Ligne de facture éditable ────────────────────────────────────────────────
function LigneFacture({ ligne, index, produits, onChange, onRemove }) {
  const montant = parseFloat(ligne.pu || 0) * parseInt(ligne.quantite || 0);
  return (
    <View style={styles.ligneRow}>
      <Text style={styles.ligneNum}>{index + 1}</Text>

      <ProduitPicker
        produits={produits}
        onSelect={(p) => onChange({
          ...ligne,
          designation: p.design,
          pu: String(p.prix_vente),
          produit_id: p.id,    // ← clé pour la décrémentation stock
        })}
      >
        <TextInput
          style={[styles.ligneInput, styles.ligneDesignation, ligne.produit_id && styles.ligneLinked]}
          value={ligne.designation}
          onChangeText={v => onChange({ ...ligne, designation: v, produit_id: null })}
          placeholder="Désignation…"
          placeholderTextColor={C.textDim}
          multiline
        />
      </ProduitPicker>

      <TextInput
        style={[styles.ligneInput, styles.ligneQte]}
        value={String(ligne.quantite)}
        onChangeText={v => onChange({ ...ligne, quantite: v })}
        keyboardType="numeric"
        placeholder="1"
        placeholderTextColor={C.textDim}
      />

      <TextInput
        style={[styles.ligneInput, styles.lignePU]}
        value={String(ligne.pu)}
        onChangeText={v => onChange({ ...ligne, pu: v })}
        keyboardType="numeric"
        placeholder="0"
        placeholderTextColor={C.textDim}
      />

      <Text style={styles.ligneMontant}>{fmt(montant)}</Text>

      <TouchableOpacity onPress={onRemove} style={styles.ligneRemove}>
        <Text style={{ color: C.danger, fontSize: 16 }}>✕</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── Aperçu Facture ───────────────────────────────────────────────────────────
function ApercuFacture({ facture }) {
  const { numFacture, date, client, lignes } = facture;
  const total = lignes.reduce((s, l) => s + parseFloat(l.pu || 0) * parseInt(l.quantite || 0), 0);

  return (
    <View style={styles.invoiceWrap}>
      <View style={styles.invoiceHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.invoiceTitle}>FACTURE</Text>
          <Text style={styles.invoiceField}>N° <Text style={styles.invoiceValue}>{numFacture}</Text></Text>
          <Text style={styles.invoiceField}>Date : <Text style={styles.invoiceValue}>{date}</Text></Text>
          <Text style={styles.invoiceField}>Doit M. : <Text style={styles.invoiceValue}>
            {client ? `${client.nom} ${client.prenom || ''}`.trim() : '_______________'}
          </Text></Text>
          <Text style={styles.invoiceField}>Adresse : <Text style={styles.invoiceValue}>
            {client?.adresse || '_______________'}
          </Text></Text>
        </View>
        <View style={styles.invoiceStampBox}>
          <Text style={styles.invoiceStampText}>CACHET</Text>
        </View>
      </View>

      <View style={styles.invoiceTable}>
        <View style={[styles.invoiceRow, styles.invoiceRowHeader]}>
          <Text style={[styles.invoiceCell, styles.invoiceCellQte, styles.invoiceTh]}>Qté</Text>
          <Text style={[styles.invoiceCell, styles.invoiceCellDes, styles.invoiceTh]}>DÉSIGNATION</Text>
          <Text style={[styles.invoiceCell, styles.invoiceCellPU, styles.invoiceTh]}>P.U</Text>
          <Text style={[styles.invoiceCell, styles.invoiceCellMt, styles.invoiceTh]}>MONTANT</Text>
        </View>

        {lignes.map((l, i) => {
          const mt = parseFloat(l.pu || 0) * parseInt(l.quantite || 0);
          return (
            <View key={i} style={[styles.invoiceRow, i % 2 === 0 ? styles.invoiceRowEven : {}]}>
              <Text style={[styles.invoiceCell, styles.invoiceCellQte]}>{l.quantite}</Text>
              <Text style={[styles.invoiceCell, styles.invoiceCellDes]}>{l.designation}</Text>
              <Text style={[styles.invoiceCell, styles.invoiceCellPU]}>{fmt(l.pu)}</Text>
              <Text style={[styles.invoiceCell, styles.invoiceCellMt]}>{fmt(mt)}</Text>
            </View>
          );
        })}

        {Array.from({ length: Math.max(0, 8 - lignes.length) }).map((_, i) => (
          <View key={`empty-${i}`} style={[styles.invoiceRow, (lignes.length + i) % 2 === 0 ? styles.invoiceRowEven : {}]}>
            <Text style={[styles.invoiceCell, styles.invoiceCellQte]}> </Text>
            <Text style={[styles.invoiceCell, styles.invoiceCellDes]}> </Text>
            <Text style={[styles.invoiceCell, styles.invoiceCellPU]}> </Text>
            <Text style={[styles.invoiceCell, styles.invoiceCellMt]}> </Text>
          </View>
        ))}

        <View style={[styles.invoiceRow, styles.invoiceRowTotal]}>
          <Text style={[styles.invoiceCell, { flex: 3, textAlign: 'right', fontWeight: '800', color: '#78350f', paddingRight: 8, fontSize: 11 }]}>TOTAL</Text>
          <Text style={[styles.invoiceCell, styles.invoiceCellMt, { fontWeight: '800', color: '#78350f', fontSize: 12 }]}>{fmt(total)} Ar</Text>
        </View>
      </View>

      <View style={styles.invoiceArreteWrap}>
        <Text style={styles.invoiceArreteLabel}>Arrêtée à la somme de :</Text>
        <Text style={styles.invoiceArreteValue}>{nombreEnLettres(total)}</Text>
      </View>

      <View style={styles.invoiceSignRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.invoiceSignLabel}>Le client</Text>
          <View style={styles.invoiceSignLine} />
        </View>
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <Text style={styles.invoiceSignLabel}>Signature</Text>
          <View style={styles.invoiceSignLine} />
        </View>
      </View>
    </View>
  );
}

// ─── Carte historique de facture ──────────────────────────────────────────────
function HistFactCard({ item, onPress }) {
  const initials = item.client ? (item.client.nom?.[0] || '?').toUpperCase() : '?';
  const colors = ['#38bdf8', '#34d399', '#a78bfa', '#fbbf24', '#f87171'];
  const col = colors[Math.abs(item.numFacture?.charCodeAt(4) || 0) % 5];

  return (
    <TouchableOpacity style={styles.histCard} onPress={onPress} activeOpacity={0.75}>
      <View style={[styles.histCardAvatar, { backgroundColor: col + '22', borderColor: col }]}>
        <Text style={[styles.histCardAvatarText, { color: col }]}>{initials}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 3 }}>
          <Text style={styles.histCardNum}>{item.numFacture}</Text>
          <View style={styles.histCardBadge}>
            <Text style={styles.histCardBadgeText}>{item.lignes?.length || 0} ligne{(item.lignes?.length || 0) > 1 ? 's' : ''}</Text>
          </View>
        </View>
        <Text style={styles.histCardClient}>{item.client ? `${item.client.nom} ${item.client.prenom || ''}`.trim() : 'Client inconnu'}</Text>
        <Text style={styles.histCardDate}>📅 {item.date}</Text>
        {item.note ? <Text style={styles.histCardNote} numberOfLines={1}>📝 {item.note}</Text> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.histCardTotal}>{fmt(item.total)}</Text>
        <Text style={styles.histCardTotalLabel}>Ar</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─── Écran principal Facturation ──────────────────────────────────────────────
export default function FacturationScreen({ showToast, onVentesChanged, onFacturesSaved }) {
  const [step, setStep]           = useState('form');
  const [clients, setClients]     = useState([]);
  const [produits, setProduits]   = useState([]);
  const [loadingC, setLoadingC]   = useState(false);
  const [loadingP, setLoadingP]   = useState(false);
  const [saving, setSaving]       = useState(false);

  const [clientSel, setClientSel] = useState(null);
  const [lignes, setLignes]       = useState([EMPTY_LINE()]);
  const [numFacture]              = useState(genNumFact());
  const [dateFacture]             = useState(today());
  const [note, setNote]           = useState('');

  const [facturesHist, setFacturesHist] = useState([]);
  const [showHist, setShowHist]         = useState(false);
  const [histDetail, setHistDetail]     = useState(null);

  useEffect(() => {
    fetchClients();
    fetchProduits();
    loadFacturesHist();
  }, []);

  const loadFacturesHist = async () => {
    try {
      const raw = await AsyncStorage.getItem(HIST_KEY);
      if (raw) setFacturesHist(JSON.parse(raw));
    } catch (_) {}
  };

  const saveFacturesHist = async (list) => {
    try { await AsyncStorage.setItem(HIST_KEY, JSON.stringify(list)); } catch (_) {}
  };

  const fetchClients = async () => {
    setLoadingC(true);
    try {
      const res  = await fetch(API_CLIENTS);
      const data = await res.json();
      setClients(Array.isArray(data) ? data : []);
    } catch (e) {
      showToast && showToast('Erreur chargement clients', 'error');
    } finally { setLoadingC(false); }
  };

  const fetchProduits = async () => {
    setLoadingP(true);
    try {
      const res  = await fetch(API_PRODUITS);
      const data = await res.json();
      setProduits(Array.isArray(data) ? data : []);
    } catch (e) {
      showToast && showToast('Erreur chargement produits', 'error');
    } finally { setLoadingP(false); }
  };

  const total = lignes.reduce((s, l) => s + parseFloat(l.pu || 0) * parseInt(l.quantite || 0), 0);

  const updateLigne = (key, updated) => setLignes(prev => prev.map(l => l.key === key ? { ...updated, key } : l));
  const removeLigne = (key)          => setLignes(prev => prev.filter(l => l.key !== key));
  const addLigne    = ()             => setLignes(prev => [...prev, EMPTY_LINE()]);

  const validerForm = () => {
    if (!clientSel) { Alert.alert('Client requis', 'Veuillez sélectionner un client.'); return; }
    const lignesOk = lignes.filter(l =>(l.designation || '').trim() && parseFloat(l.pu) > 0 && parseInt(l.quantite) > 0);
    if (lignesOk.length === 0) { Alert.alert('Lignes requises', 'Ajoutez au moins une ligne valide.'); return; }
    setStep('preview');
  };

  // ── Enregistrement — le produit_id est envoyé pour décrémentation stock ──
  const enregistrerFacture = async () => {
    const lignesOk = lignes.filter(l =>(l.designation || '').trim() && parseFloat(l.pu) > 0 && parseInt(l.quantite) > 0);
    setSaving(true);
    try {
      let errors = 0;
      for (const l of lignesOk) {
        const body = {
          numProduit: l.produit_id ? String(l.produit_id) : numFacture,
          design:     l.designation,
          prix:       parseFloat(l.pu),
          quantite:   parseInt(l.quantite),
          numClient:  clientSel?.id ?? null,
          numFacture: numFacture,
          produit_id: l.produit_id ?? null,  // ← décrémente le stock côté PHP
        };
        const res  = await fetch(API_VENTES, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (data.error) errors++;
      }

      // Sauvegarder dans l'historique persistant
      const factureSaved = {
        numFacture, date: dateFacture, client: clientSel,
        lignes: lignesOk, total, note,
        savedAt: new Date().toISOString(),
      };
      const newHist = [factureSaved, ...facturesHist.slice(0, 99)];
      setFacturesHist(newHist);
      saveFacturesHist(newHist);

      // Notifier App.js pour mettre à jour le journal
      onFacturesSaved && onFacturesSaved(newHist);

      if (errors === 0) {
        showToast && showToast(`✅ Facture ${numFacture} enregistrée`, 'success');
        onVentesChanged && onVentesChanged();
        // Rafraîchir les produits pour avoir les stocks mis à jour
        fetchProduits();
        setStep('done');
      } else {
        showToast && showToast(`⚠️ Enregistrement partiel (${errors} erreur${errors > 1 ? 's' : ''})`, 'warn');
        onVentesChanged && onVentesChanged();
        fetchProduits();
        setStep('done');
      }
    } catch (e) {
      showToast && showToast('Erreur réseau : ' + e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const partagerFacture = async () => {
    const lignesOk = lignes.filter(l =>(l.designation || '').trim() && parseFloat(l.pu) > 0 && parseInt(l.quantite) > 0);
    const sep = '─'.repeat(38);
    const rows = lignesOk.map(l => {
      const mt = parseFloat(l.pu) * parseInt(l.quantite);
      return `${String(l.quantite).padStart(3)} │ ${l.designation.slice(0, 18).padEnd(18)} │ ${fmt(l.pu).padStart(8)} │ ${fmt(mt).padStart(10)}`;
    }).join('\n');
    const text = [
      `╔══════════════════════════════════════╗`,
      `║             FACTURE                  ║`,
      `╚══════════════════════════════════════╝`,
      `N°     : ${numFacture}`,
      `Date   : ${dateFacture}`,
      `Client : ${clientSel ? `${clientSel.nom} ${clientSel.prenom || ''}` : '—'}`,
      `Adresse: ${clientSel?.adresse || '—'}`,
      sep,
      `Qté │ Désignation        │     P.U.  │    Montant`,
      sep,
      rows,
      sep,
      `TOTAL : ${fmt(total)} Ar`,
      sep,
      `Arrêtée à la somme de :`,
      nombreEnLettres(total),
      note ? `\nNote : ${note}` : '',
    ].join('\n');
    await Share.share({ message: text, title: `Facture ${numFacture}` });
  };

  const nouvelleFacture = () => {
    setClientSel(null);
    setLignes([EMPTY_LINE()]);
    setNote('');
    setStep('form');
    // Recharger les produits pour avoir les stocks à jour
    fetchProduits();
  };

  const facture = { numFacture, date: dateFacture, client: clientSel, lignes: lignes.filter(l => l.designation), note };

  // ════════════════════════════════════════════════════════════════════════════
  return (
    <View style={{ flex: 1 }}>
      {/* En-tête */}
      <View style={styles.screenHeader}>
        <View>
          <Text style={styles.screenTitle}>🧾 Facturation</Text>
          <Text style={styles.screenSub}>
            {step === 'form' ? 'Remplissez la facture' : step === 'preview' ? 'Vérifiez avant validation' : 'Facture enregistrée ✓'}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity style={styles.headerBtn} onPress={() => setShowHist(true)}>
            <Text style={{ fontSize: 16 }}>📋</Text>
            {facturesHist.length > 0 && (
              <View style={styles.headerBtnBadge}>
                <Text style={styles.headerBtnBadgeText}>{facturesHist.length > 99 ? '99+' : facturesHist.length}</Text>
              </View>
            )}
          </TouchableOpacity>
          {step !== 'form' && (
            <TouchableOpacity style={styles.headerBtn} onPress={partagerFacture}>
              <Text style={{ fontSize: 16 }}>📤</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Stepper */}
      <View style={styles.stepper}>
        {[['form', '1', 'Saisie'], ['preview', '2', 'Aperçu'], ['done', '3', 'Validé']].map(([key, num, label]) => {
          const isActive = step === key;
          const isDone = (step === 'preview' && key === 'form') || step === 'done';
          return (
            <View key={key} style={styles.stepItem}>
              <View style={[styles.stepCircle, isActive && styles.stepCircleActive, isDone && styles.stepCircleDone]}>
                {isDone && key !== step
                  ? <Text style={{ color: C.success, fontSize: 13 }}>✓</Text>
                  : <Text style={[styles.stepNum, (isActive || isDone) && styles.stepNumActive]}>{num}</Text>
                }
              </View>
              <Text style={[styles.stepLabel, isActive && { color: C.accent }]}>{label}</Text>
              {key !== 'done' && (
                <View style={[
                  styles.stepLine,
                  ((step === 'preview' && key === 'form') || step === 'done') && styles.stepLineDone,
                  (step === 'done' && key === 'preview') && styles.stepLineDone,
                ]} />
              )}
            </View>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 80 }} showsVerticalScrollIndicator={false}>

        {/* ══════ ÉTAPE 1 : FORMULAIRE ══════ */}
        {step === 'form' && (
          <View style={styles.formSection}>

            {/* Client */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Text style={styles.cardTitleIcon}>👤</Text>
                <Text style={styles.cardTitle}>Client</Text>
              </View>
              <ClientPicker clients={clients} selected={clientSel} onSelect={setClientSel} loading={loadingC} />
              {clientSel && (
                <View style={styles.clientInfoBox}>
                  {clientSel.telephone && <Text style={styles.clientInfoText}>📞 {clientSel.telephone}</Text>}
                  {clientSel.email     && <Text style={styles.clientInfoText}>✉️  {clientSel.email}</Text>}
                  {clientSel.nb_achats !== undefined && (
                    <Text style={styles.clientInfoText}>🛒 {clientSel.nb_achats} achat(s) · {fmt(clientSel.total_achats)} Ar au total</Text>
                  )}
                </View>
              )}
            </View>

            {/* Infos facture */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Text style={styles.cardTitleIcon}>📄</Text>
                <Text style={styles.cardTitle}>Informations</Text>
              </View>
              <View style={styles.infoRow}>
                <View style={styles.infoCell}>
                  <Text style={styles.infoLabel}>N° Facture</Text>
                  <Text style={styles.infoValue}>{numFacture}</Text>
                </View>
                <View style={styles.infoCell}>
                  <Text style={styles.infoLabel}>Date</Text>
                  <Text style={styles.infoValue}>{dateFacture}</Text>
                </View>
              </View>
            </View>

            {/* Lignes produits */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Text style={styles.cardTitleIcon}>📦</Text>
                <Text style={styles.cardTitle}>Lignes de produits</Text>
              </View>
              <Text style={styles.cardHint}>Tapez dans "Désignation" pour chercher un produit — le stock sera automatiquement décrémenté</Text>

              <View style={[styles.ligneRow, styles.ligneHeader]}>
                <Text style={[styles.ligneHeaderText, { width: 20 }]}>#</Text>
                <Text style={[styles.ligneHeaderText, styles.ligneDesignation]}>Désignation</Text>
                <Text style={[styles.ligneHeaderText, styles.ligneQte]}>Qté</Text>
                <Text style={[styles.ligneHeaderText, styles.lignePU]}>P.U.</Text>
                <Text style={[styles.ligneHeaderText, styles.ligneMontantH]}>Montant</Text>
                <View style={{ width: 28 }} />
              </View>

              {lignes.map((l, i) => (
                <LigneFacture
                  key={l.key}
                  ligne={l}
                  index={i}
                  produits={produits}
                  onChange={(updated) => updateLigne(l.key, updated)}
                  onRemove={() => removeLigne(l.key)}
                />
              ))}

              <TouchableOpacity style={styles.addLigneBtn} onPress={addLigne}>
                <Text style={styles.addLigneBtnText}>＋ Ajouter une ligne</Text>
              </TouchableOpacity>
            </View>

            {/* Note */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <Text style={styles.cardTitleIcon}>📝</Text>
                <Text style={styles.cardTitle}>Note (optionnel)</Text>
              </View>
              <TextInput
                style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
                placeholder="Conditions, remarques…"
                placeholderTextColor={C.textDim}
                value={note}
                onChangeText={setNote}
                multiline
              />
            </View>

            {/* Total */}
            <View style={styles.totalPreviewBox}>
              <Text style={styles.totalPreviewLabel}>Total estimé</Text>
              <Text style={styles.totalPreviewValue}>{fmt(total)} Ar</Text>
              <Text style={styles.totalPreviewSub}>{nombreEnLettres(total)}</Text>
            </View>

            <TouchableOpacity style={styles.btnPrimary} onPress={validerForm}>
              <Text style={styles.btnPrimaryText}>👁 Voir l'aperçu →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ══════ ÉTAPE 2 : APERÇU ══════ */}
        {step === 'preview' && (
          <View style={styles.formSection}>
            <Text style={styles.previewHint}>Vérifiez la facture avant d'enregistrer</Text>
            <ApercuFacture facture={facture} />

            {saving ? (
              <View style={{ alignItems: 'center', padding: 20 }}>
                <ActivityIndicator size="large" color={C.accent} />
                <Text style={{ color: C.textMuted, marginTop: 10 }}>Enregistrement & mise à jour du stock…</Text>
              </View>
            ) : (
              <>
                <TouchableOpacity style={styles.btnPrimary} onPress={enregistrerFacture}>
                  <Text style={styles.btnPrimaryText}>✅ Valider & Enregistrer</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnSecondary} onPress={() => setStep('form')}>
                  <Text style={styles.btnSecondaryText}>← Retour au formulaire</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnShare} onPress={partagerFacture}>
                  <Text style={styles.btnShareText}>📤 Partager la facture</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        )}

        {/* ══════ ÉTAPE 3 : DONE ══════ */}
        {step === 'done' && (
          <View style={styles.formSection}>
            <View style={styles.doneBox}>
              <Text style={styles.doneIcon}>✅</Text>
              <Text style={styles.doneTitle}>Facture enregistrée !</Text>
              <Text style={styles.doneSub}>N° {numFacture}</Text>
              <Text style={styles.doneTotal}>{fmt(total)} Ar</Text>
              <Text style={styles.doneSub}>{clientSel ? `${clientSel.nom} ${clientSel.prenom || ''}` : ''}</Text>
              <View style={styles.doneStockNote}>
                <Text style={styles.doneStockNoteText}>📦 Le stock a été mis à jour automatiquement</Text>
              </View>
            </View>
            <ApercuFacture facture={facture} />
            <TouchableOpacity style={styles.btnPrimary} onPress={partagerFacture}>
              <Text style={styles.btnPrimaryText}>📤 Partager</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btnSecondary} onPress={nouvelleFacture}>
              <Text style={styles.btnSecondaryText}>➕ Nouvelle facture</Text>
            </TouchableOpacity>
          </View>
        )}

      </ScrollView>

      {/* ── Modal Historique ── */}
      <Modal visible={showHist} transparent animationType="slide">
        <View style={styles.pickerOverlay}>
          <View style={[styles.pickerModal, { maxHeight: '90%' }]}>
            <View style={styles.pickerHeader}>
              <View>
                <Text style={styles.pickerTitle}>📋 Historique des factures</Text>
                <Text style={{ color: C.textDim, fontSize: 11, marginTop: 2 }}>{facturesHist.length} facture{facturesHist.length !== 1 ? 's' : ''} enregistrée{facturesHist.length !== 1 ? 's' : ''}</Text>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setShowHist(false)}>
                <Text style={{ color: C.textMuted, fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
            </View>
            {facturesHist.length === 0 ? (
              <View style={{ padding: 40, alignItems: 'center' }}>
                <Text style={{ fontSize: 40, marginBottom: 12 }}>🧾</Text>
                <Text style={{ color: C.textDim, fontSize: 14 }}>Aucune facture enregistrée</Text>
              </View>
            ) : (
              <FlatList
                data={facturesHist}
                keyExtractor={(_, i) => String(i)}
                renderItem={({ item }) => (
                  <HistFactCard item={item} onPress={() => setHistDetail(item)} />
                )}
                ItemSeparatorComponent={() => <View style={{ height: 6 }} />}
                contentContainerStyle={{ paddingVertical: 8 }}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* ── Modal Détail facture ── */}
      <Modal visible={!!histDetail} transparent animationType="slide">
        <View style={styles.pickerOverlay}>
          <View style={[styles.pickerModal, { maxHeight: '90%' }]}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>{histDetail?.numFacture}</Text>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setHistDetail(null)}>
                <Text style={{ color: C.textMuted, fontSize: 16 }}>✕</Text>
              </TouchableOpacity>
            </View>
            {histDetail && (
              <ScrollView>
                <ApercuFacture facture={{ ...histDetail, lignes: histDetail.lignes || [] }} />
                <TouchableOpacity
                  style={[styles.btnShare, { marginTop: 16 }]}
                  onPress={async () => {
                    const sep = '─'.repeat(38);
                    const rows = (histDetail.lignes || []).map(l => {
                      const mt = parseFloat(l.pu) * parseInt(l.quantite);
                      return `${String(l.quantite).padStart(3)} │ ${l.designation.slice(0, 18).padEnd(18)} │ ${fmt(l.pu).padStart(8)} │ ${fmt(mt).padStart(10)}`;
                    }).join('\n');
                    const text = [
                      `FACTURE N° ${histDetail.numFacture}`,
                      `Date   : ${histDetail.date}`,
                      `Client : ${histDetail.client ? `${histDetail.client.nom} ${histDetail.client.prenom || ''}` : '—'}`,
                      sep, rows, sep,
                      `TOTAL : ${fmt(histDetail.total)} Ar`,
                    ].join('\n');
                    await Share.share({ message: text, title: `Facture ${histDetail.numFacture}` });
                  }}
                >
                  <Text style={styles.btnShareText}>📤 Partager cette facture</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  screenHeader:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  screenTitle:      { fontSize: 20, fontWeight: '800', color: C.text },
  screenSub:        { fontSize: 11, color: C.textDim, marginTop: 2 },
  headerBtn:        { backgroundColor: C.surface, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: C.border },
  headerBtnBadge:   { position: 'absolute', top: -4, right: -4, backgroundColor: C.accent, borderRadius: 8, minWidth: 16, paddingHorizontal: 3, alignItems: 'center' },
  headerBtnBadgeText:{ color: C.bg, fontSize: 9, fontWeight: '800' },
  closeBtn:         { backgroundColor: C.surfaceAlt, borderRadius: 8, padding: 8, borderWidth: 1, borderColor: C.border },

  stepper:          { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginBottom: 8 },
  stepItem:         { flex: 1, alignItems: 'center', position: 'relative' },
  stepCircle:       { width: 32, height: 32, borderRadius: 16, backgroundColor: C.surface, borderWidth: 2, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  stepCircleActive: { borderColor: C.accent, backgroundColor: C.accentDark },
  stepCircleDone:   { borderColor: C.success, backgroundColor: C.successGlow },
  stepNum:          { color: C.textDim, fontWeight: '700', fontSize: 13 },
  stepNumActive:    { color: C.white },
  stepLabel:        { color: C.textDim, fontSize: 10, marginTop: 4, fontWeight: '600' },
  stepLine:         { position: 'absolute', right: 0, top: 15, width: '50%', height: 2, backgroundColor: C.border },
  stepLineDone:     { backgroundColor: C.success },

  formSection:      { padding: 14, gap: 12 },
  card:             { backgroundColor: C.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.border },
  cardTitleRow:     { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  cardTitleIcon:    { fontSize: 16 },
  cardTitle:        { color: C.text, fontWeight: '700', fontSize: 14 },
  cardHint:         { color: C.textDim, fontSize: 10, marginBottom: 10, fontStyle: 'italic', lineHeight: 16 },

  pickerBtn:        { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surfaceAlt, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.border },
  pickerChevron:    { backgroundColor: C.accentGlow, borderRadius: 6, padding: 4 },
  pickerSelected:   { color: C.text, fontWeight: '700', fontSize: 14 },
  pickerSub:        { color: C.textDim, fontSize: 11, marginTop: 2 },
  pickerPlaceholder:{ color: C.textDim, flex: 1, fontSize: 14 },
  clientInfoBox:    { marginTop: 10, backgroundColor: C.surfaceAlt, borderRadius: 10, padding: 10, gap: 4, borderLeftWidth: 3, borderLeftColor: C.accent },
  clientInfoText:   { color: C.textMuted, fontSize: 12 },

  infoRow:          { flexDirection: 'row', gap: 12 },
  infoCell:         { flex: 1, backgroundColor: C.surfaceAlt, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: C.border },
  infoLabel:        { color: C.textDim, fontSize: 10, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
  infoValue:        { color: C.accent, fontWeight: '800', fontSize: 13 },

  ligneHeader:      { borderBottomWidth: 1, borderBottomColor: C.border, paddingBottom: 6, marginBottom: 4 },
  ligneHeaderText:  { color: C.textDim, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  ligneRow:         { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  ligneNum:         { color: C.textDim, fontSize: 11, width: 20, textAlign: 'center' },
  ligneInput:       { backgroundColor: C.surfaceAlt, borderRadius: 8, borderWidth: 1, borderColor: C.border, padding: 8, color: C.text, fontSize: 12 },
  ligneLinked:      { borderColor: C.accentDark + '88' },
  ligneDesignation: { flex: 3 },
  ligneQte:         { width: 40, textAlign: 'center' },
  lignePU:          { width: 70, textAlign: 'right' },
  ligneMontant:     { width: 72, color: C.success, fontWeight: '700', fontSize: 12, textAlign: 'right' },
  ligneMontantH:    { width: 72, textAlign: 'right' },
  ligneRemove:      { width: 28, alignItems: 'center' },
  addLigneBtn:      { borderWidth: 1, borderColor: C.accent, borderRadius: 10, borderStyle: 'dashed', padding: 12, alignItems: 'center', marginTop: 6 },
  addLigneBtnText:  { color: C.accent, fontWeight: '600', fontSize: 13 },

  input:            { backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 12, color: C.text, fontSize: 14 },

  totalPreviewBox:  { backgroundColor: C.accentGlow, borderRadius: 16, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: C.accent + '44' },
  totalPreviewLabel:{ color: C.textMuted, fontSize: 12, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 },
  totalPreviewValue:{ color: C.accent, fontWeight: '900', fontSize: 32 },
  totalPreviewSub:  { color: C.textDim, fontSize: 11, marginTop: 6, textAlign: 'center', fontStyle: 'italic' },

  btnPrimary:       { backgroundColor: C.accentDark, borderRadius: 14, padding: 16, alignItems: 'center' },
  btnPrimaryText:   { color: C.white, fontWeight: '800', fontSize: 15 },
  btnSecondary:     { backgroundColor: C.surfaceAlt, borderRadius: 14, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: C.border },
  btnSecondaryText: { color: C.textMuted, fontWeight: '600', fontSize: 14 },
  btnShare:         { backgroundColor: C.purpleGlow, borderRadius: 14, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: C.purple + '44' },
  btnShareText:     { color: C.purple, fontWeight: '600', fontSize: 14 },

  pickerOverlay:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  pickerModal:      { backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 40, maxHeight: '80%', borderTopWidth: 1, borderColor: C.border },
  pickerHeader:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  pickerTitle:      { color: C.text, fontWeight: '800', fontSize: 16 },
  pickerSearch:     { backgroundColor: C.surfaceAlt, borderRadius: 10, padding: 10, color: C.text, marginBottom: 10, borderWidth: 1, borderColor: C.border },
  pickerItem:       { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border, flexDirection: 'row', alignItems: 'center', gap: 10 },
  pickerItemActive: { backgroundColor: C.accentGlow, paddingHorizontal: 8, borderRadius: 8 },
  pickerItemRupture:{ opacity: 0.7 },
  pickerItemAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.surfaceAlt, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
  pickerItemAvatarText:{ color: C.accent, fontWeight: '800', fontSize: 13 },
  pickerItemName:   { color: C.text, fontWeight: '600', fontSize: 14 },
  pickerItemSub:    { color: C.textDim, fontSize: 11, marginTop: 2 },
  newClientBtn:     { backgroundColor: C.surfaceAlt, borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 12, borderWidth: 1, borderColor: C.border },
  newClientBtnText: { color: C.accent, fontWeight: '600', fontSize: 13 },

  previewHint:      { color: C.textDim, fontSize: 11, textAlign: 'center', marginBottom: 8, fontStyle: 'italic' },
  invoiceWrap:      { backgroundColor: C.invoice, borderRadius: 4, padding: 14, borderWidth: 2, borderColor: C.invoiceBorder, marginBottom: 4 },
  invoiceHeader:    { flexDirection: 'row', marginBottom: 12, alignItems: 'flex-start' },
  invoiceTitle:     { fontSize: 18, fontWeight: '900', color: '#78350f', letterSpacing: 2, marginBottom: 6 },
  invoiceField:     { fontSize: 11, color: '#44403c', marginBottom: 3 },
  invoiceValue:     { fontWeight: '700', color: '#1c1917' },
  invoiceStampBox:  { width: 60, height: 60, borderWidth: 1, borderColor: '#d6d3d1', borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  invoiceStampText: { color: '#a8a29e', fontSize: 9 },
  invoiceTable:     { borderWidth: 1, borderColor: '#a8a29e' },
  invoiceRow:       { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#d6d3d1' },
  invoiceRowHeader: { backgroundColor: '#fef3c7' },
  invoiceRowEven:   { backgroundColor: '#fffbeb' },
  invoiceRowTotal:  { backgroundColor: '#fef08a', borderTopWidth: 2, borderTopColor: '#92400e' },
  invoiceCell:      { fontSize: 10, color: '#1c1917', padding: 5, borderRightWidth: 1, borderRightColor: '#d6d3d1' },
  invoiceTh:        { fontWeight: '800', color: '#78350f', fontSize: 10 },
  invoiceCellQte:   { width: 32, textAlign: 'center' },
  invoiceCellDes:   { flex: 1 },
  invoiceCellPU:    { width: 70, textAlign: 'right' },
  invoiceCellMt:    { width: 80, textAlign: 'right', borderRightWidth: 0 },
  invoiceArreteWrap:{ marginTop: 8, borderTopWidth: 1, borderTopColor: '#d6d3d1', paddingTop: 8 },
  invoiceArreteLabel:{ fontSize: 10, color: '#44403c', marginBottom: 2 },
  invoiceArreteValue:{ fontSize: 11, fontWeight: '700', color: '#1c1917', fontStyle: 'italic' },
  invoiceSignRow:   { flexDirection: 'row', marginTop: 20, gap: 20 },
  invoiceSignLabel: { fontSize: 10, color: '#44403c', marginBottom: 20 },
  invoiceSignLine:  { height: 1, backgroundColor: '#a8a29e' },

  doneBox:          { backgroundColor: C.successGlow, borderRadius: 20, padding: 28, alignItems: 'center', borderWidth: 1, borderColor: C.success + '44' },
  doneIcon:         { fontSize: 52, marginBottom: 10 },
  doneTitle:        { color: C.success, fontWeight: '900', fontSize: 22, marginBottom: 4 },
  doneSub:          { color: C.textMuted, fontSize: 13 },
  doneTotal:        { color: C.accent, fontWeight: '900', fontSize: 32, marginVertical: 8 },
  doneStockNote:    { marginTop: 12, backgroundColor: C.surfaceAlt, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: C.border },
  doneStockNoteText:{ color: C.textDim, fontSize: 11 },

  histCard:         { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surfaceAlt, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: C.border, gap: 12 },
  histCardAvatar:   { width: 42, height: 42, borderRadius: 21, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  histCardAvatarText:{ fontWeight: '800', fontSize: 16 },
  histCardNum:      { color: C.accent, fontWeight: '800', fontSize: 13 },
  histCardBadge:    { backgroundColor: C.surfaceHover, borderRadius: 20, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1, borderColor: C.border },
  histCardBadgeText:{ color: C.textDim, fontSize: 10 },
  histCardClient:   { color: C.text, fontSize: 12, fontWeight: '600', marginBottom: 2 },
  histCardDate:     { color: C.textDim, fontSize: 10 },
  histCardNote:     { color: C.textDim, fontSize: 10, fontStyle: 'italic', marginTop: 2 },
  histCardTotal:    { color: C.success, fontWeight: '900', fontSize: 16 },
  histCardTotalLabel:{ color: C.textDim, fontSize: 10 },
});