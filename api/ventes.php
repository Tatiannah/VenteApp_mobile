<?php
require 'config.php';

$method = $_SERVER['REQUEST_METHOD'];

// ─── GET - Lire toutes les ventes ─────────────────────────────────────────────
if ($method === 'GET') {
    $sql = "
        SELECT v.*, 
               c.nom AS client_nom, 
               c.prenom AS client_prenom
        FROM vente v
        LEFT JOIN client c ON c.id = v.numClient
        ORDER BY v.created_at DESC
    ";
    $result = $conn->query($sql);
    $data = [];
    while ($row = $result->fetch_assoc()) {
        $row['montant'] = $row['prix'] * $row['quantite'];
        $data[] = $row;
    }
    echo json_encode($data);
}

// ─── POST - Ajouter une vente ET décrémenter le stock ────────────────────────
elseif ($method === 'POST') {
    $body       = json_decode(file_get_contents("php://input"), true);

    $numProduit = $conn->real_escape_string($body['numProduit'] ?? '');
    $design     = $conn->real_escape_string($body['design']     ?? '');
    $prix       = floatval($body['prix']     ?? 0);
    $quantite   = intval($body['quantite']   ?? 0);
    $numClient  = isset($body['numClient'])  ? intval($body['numClient'])  : null;
    $numFacture = isset($body['numFacture']) ? $conn->real_escape_string($body['numFacture']) : null;
    $produit_id = isset($body['produit_id']) ? intval($body['produit_id']) : null;

    // Valeurs SQL pour les champs nullable
    $numClientSQL  = $numClient  ? $numClient          : 'NULL';
    $numFactureSQL = $numFacture ? "'$numFacture'"      : 'NULL';
    $produitIdSQL  = $produit_id ? $produit_id          : 'NULL';

    // INSERT complet avec produit_id (nécessaire pour ajuster le stock au PUT/DELETE)
    $sql = "INSERT INTO vente (numProduit, design, prix, quantite, numClient, numFacture, produit_id, created_at)
            VALUES ('$numProduit', '$design', $prix, $quantite, $numClientSQL, $numFactureSQL, $produitIdSQL, NOW())";

    if (!$conn->query($sql)) {
        // Fallback : essai sans les colonnes optionnelles au cas où elles n'existent pas encore
        $sql2 = "INSERT INTO vente (numProduit, design, prix, quantite, produit_id)
                 VALUES ('$numProduit', '$design', $prix, $quantite, $produitIdSQL)";
        if (!$conn->query($sql2)) {
            echo json_encode(["error" => $conn->error]);
            $conn->close(); exit;
        }
    }

    $newId = $conn->insert_id;

    // ── Décrémenter le stock si le produit est connu ──────────────
    if ($produit_id && $quantite > 0) {
        $conn->query("UPDATE produit SET stock = GREATEST(0, stock - $quantite) WHERE id = $produit_id");
    }

    echo json_encode(["success" => true, "id" => $newId]);
}

// ─── PUT - Modifier une vente ────────────────────────────────────────────────
elseif ($method === 'PUT') {
    $body       = json_decode(file_get_contents("php://input"), true);
    $id         = intval($body['id']);
    $numProduit = $conn->real_escape_string($body['numProduit'] ?? '');
    $design     = $conn->real_escape_string($body['design']     ?? '');
    $prix       = floatval($body['prix']     ?? 0);
    $quantite   = intval($body['quantite']   ?? 0);

    // Récupérer ancienne quantité + produit_id pour ajuster le stock
    $old = $conn->query("SELECT quantite, produit_id FROM vente WHERE id=$id")->fetch_assoc();
    $produit_id = isset($body['produit_id']) ? intval($body['produit_id']) : $old['produit_id'];

    $sql = "UPDATE vente SET numProduit='$numProduit', design='$design', 
            prix=$prix, quantite=$quantite WHERE id=$id";
    if ($conn->query($sql)) {
        // Ajuster le stock : remettre l'ancienne qté, retirer la nouvelle
        if ($old && $old['produit_id']) {
            $diff = intval($old['quantite']) - $quantite; // positif = on remet du stock
            $conn->query("UPDATE produit SET stock = GREATEST(0, stock + ($diff)) WHERE id = " . intval($old['produit_id']));
        }
        echo json_encode(["success" => true]);
    } else {
        echo json_encode(["error" => $conn->error]);
    }
}

// ─── DELETE - Supprimer ET restaurer le stock ────────────────────────────────
elseif ($method === 'DELETE') {
    $body = json_decode(file_get_contents("php://input"), true);
    $id   = intval($body['id']);

    // Récupérer la quantité + produit_id avant suppression
    $old = $conn->query("SELECT quantite, produit_id FROM vente WHERE id=$id")->fetch_assoc();

    if ($conn->query("DELETE FROM vente WHERE id=$id")) {
        // Restaurer le stock si produit lié
        if ($old && $old['produit_id']) {
            $conn->query("UPDATE produit SET stock = stock + " . intval($old['quantite']) . " WHERE id = " . intval($old['produit_id']));
        }
        echo json_encode(["success" => true]);
    } else {
        echo json_encode(["error" => $conn->error]);
    }
}

$conn->close();
?>