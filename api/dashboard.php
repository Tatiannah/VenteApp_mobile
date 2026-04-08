<?php
require 'config.php';

// Chiffre d'affaires total
$ca = $conn->query("SELECT COALESCE(SUM(prix * quantite), 0) AS ca FROM vente")->fetch_assoc()['ca'];

// Nombre de ventes
$nb_ventes = $conn->query("SELECT COUNT(*) AS n FROM vente")->fetch_assoc()['n'];

// Nombre de clients
$nb_clients = $conn->query("SELECT COUNT(*) AS n FROM client")->fetch_assoc()['n'];

// Nombre de produits en rupture
$ruptures = $conn->query("SELECT COUNT(*) AS n FROM produit WHERE stock <= stock_min")->fetch_assoc()['n'];

// Top 5 produits par CA
$top_produits = [];
$res = $conn->query("
    SELECT design, SUM(prix * quantite) AS total
    FROM vente
    GROUP BY design
    ORDER BY total DESC
    LIMIT 5
");
while ($row = $res->fetch_assoc()) $top_produits[] = $row;

// CA par mois (12 derniers mois)
$ca_mois = [];
$res = $conn->query("
    SELECT DATE_FORMAT(created_at, '%Y-%m') AS mois, SUM(prix * quantite) AS total
    FROM vente
    WHERE created_at >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
    GROUP BY mois
    ORDER BY mois ASC
");
while ($row = $res->fetch_assoc()) $ca_mois[] = $row;

// Ventes du jour
$ventes_jour = $conn->query("
    SELECT COALESCE(SUM(prix * quantite), 0) AS total, COUNT(*) AS nb
    FROM vente WHERE DATE(created_at) = CURDATE()
")->fetch_assoc();

echo json_encode([
    "ca_total"     => floatval($ca),
    "nb_ventes"    => intval($nb_ventes),
    "nb_clients"   => intval($nb_clients),
    "ruptures"     => intval($ruptures),
    "top_produits" => $top_produits,
    "ca_par_mois"  => $ca_mois,
    "ventes_jour"  => $ventes_jour,
]);

$conn->close();
?>
