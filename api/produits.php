<?php
require 'config.php';

$method = $_SERVER['REQUEST_METHOD'];

// GET - Lire tous les produits
if ($method === 'GET') {
    $result = $conn->query("SELECT * FROM produit ORDER BY design ASC");
    $data = [];
    while ($row = $result->fetch_assoc()) {
        $row['en_rupture'] = intval($row['stock']) <= intval($row['stock_min']);
        $data[] = $row;
    }
    echo json_encode($data);
}

// POST - Ajouter un produit
elseif ($method === 'POST') {
    $body        = json_decode(file_get_contents("php://input"), true);
    $numProduit   = $conn->real_escape_string($body['numProduit']);
    $design = $conn->real_escape_string($body['design']);
    $prix_achat  = floatval($body['prix_achat'] ?? 0);
    $prix_vente  = floatval($body['prix_vente']);
    $stock       = intval($body['stock'] ?? 0);
    $stock_min   = intval($body['stock_min'] ?? 5);
    $categorie   = $conn->real_escape_string($body['categorie'] ?? '');

    $sql = "INSERT INTO produit (numProduit, design, prix_achat, prix_vente, stock, stock_min, categorie) 
            VALUES ('$numProduit', '$design', $prix_achat, $prix_vente, $stock, $stock_min, '$categorie')";
    if ($conn->query($sql)) {
        echo json_encode(["success" => true, "id" => $conn->insert_id]);
    } else {
        echo json_encode(["error" => $conn->error]);
    }
}

// PUT - Modifier un produit
elseif ($method === 'PUT') {
    $body        = json_decode(file_get_contents("php://input"), true);
    $id          = intval($body['id']);
    $numProduit   = $conn->real_escape_string($body['numProduit']);
    $design = $conn->real_escape_string($body['design']);
    $prix_achat  = floatval($body['prix_achat'] ?? 0);
    $prix_vente  = floatval($body['prix_vente']);
    $stock       = intval($body['stock'] ?? 0);
    $stock_min   = intval($body['stock_min'] ?? 5);
    $categorie   = $conn->real_escape_string($body['categorie'] ?? '');

    $sql = "UPDATE produit SET numProduit='$numProduit', design='$design',
            prix_achat=$prix_achat, prix_vente=$prix_vente, stock=$stock,
            stock_min=$stock_min, categorie='$categorie' WHERE id=$id";
    if ($conn->query($sql)) {
        echo json_encode(["success" => true]);
    } else {
        echo json_encode(["error" => $conn->error]);
    }
}

// DELETE
elseif ($method === 'DELETE') {
    $body = json_decode(file_get_contents("php://input"), true);
    $id   = intval($body['id']);
    if ($conn->query("DELETE FROM produit WHERE id=$id")) {
        echo json_encode(["success" => true]);
    } else {
        echo json_encode(["error" => $conn->error]);
    }
}

$conn->close();
?>
