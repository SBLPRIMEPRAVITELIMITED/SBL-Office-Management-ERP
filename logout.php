<?php
require_once __DIR__ . '/includes/auth.php';
sbl_logout();
header('Location: login.php');
exit;
