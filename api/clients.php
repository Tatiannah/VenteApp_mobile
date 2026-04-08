<?php
require 'config.php';

$method = $_SERVER['REQUEST_METHOD'];

// GET - Lire tous les clients (avec total achats si joint avec vente)
if ($method === 'GET') {
    $sql = "
        SELECT c.*, 
               COUNT(v.id) AS nb_achats,
               COALESCE(SUM(v.prix * v.quantite), 0) AS total_achats
        FROM client c
        LEFT JOIN vente v ON v.numClient = c.id
        GROUP BY c.id
        ORDER BY c.nom ASC
    ";
    $result = $conn->query($sql);
    $data = [];
    while ($row = $result->fetch_assoc()) {
        $data[] = $row;
    }
    echo json_encode($data);
}

// POST - Ajouter un client
elseif ($method === 'POST') {
    $body      = json_decode(file_get_contents("php://input"), true);
    $nom       = $conn->real_escape_string($body['nom']);
    $prenom    = $conn->real_escape_string($body['prenom'] ?? '');
    $email     = $conn->real_escape_string($body['email'] ?? '');
    $telephone = $conn->real_escape_string($body['telephone'] ?? '');
    $adresse   = $conn->real_escape_string($body['adresse'] ?? '');

    $sql = "INSERT INTO client (nom, prenom, email, telephone, adresse) 
            VALUES ('$nom', '$prenom', '$email', '$telephone', '$adresse')";
    if ($conn->query($sql)) {
        echo json_encode(["success" => true, "id" => $conn->insert_id]);
    } else {
        echo json_encode(["error" => $conn->error]);
    }
}

// PUT - Modifier un client
elseif ($method === 'PUT') {
    $body      = json_decode(file_get_contents("php://input"), true);
    $id        = intval($body['id']);
    $nom       = $conn->real_escape_string($body['nom']);
    $prenom    = $conn->real_escape_string($body['prenom'] ?? '');
    $email     = $conn->real_escape_string($body['email'] ?? '');
    $telephone = $conn->real_escape_string($body['telephone'] ?? '');
    $adresse   = $conn->real_escape_string($body['adresse'] ?? '');

    $sql = "UPDATE client SET nom='$nom', prenom='$prenom', email='$email',
            telephone='$telephone', adresse='$adresse' WHERE id=$id";
    if ($conn->query($sql)) {
        echo json_encode(["success" => true]);
    } else {
        echo json_encode(["error" => $conn->error]);
    }
}

// DELETE - Supprimer un client
elseif ($method === 'DELETE') {
    $body = json_decode(file_get_contents("php://input"), true);
    $id   = intval($body['id']);

    $sql = "DELETE FROM client WHERE id=$id";
    if ($conn->query($sql)) {
        echo json_encode(["success" => true]);
    } else {
        echo json_encode(["error" => $conn->error]);
    }
}

$conn->close();
?>
