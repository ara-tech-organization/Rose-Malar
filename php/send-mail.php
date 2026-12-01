<?php
/*
 * Rose Malar - mail API (PHP)
 *
 * Upload this file to any PHP hosting that can send mail (for example cPanel),
 * then put its address in the website server's .env file:
 *     MAIL_API_URL=https://your-domain.com/send-mail.php
 *     MAIL_API_KEY=<the same secret you type below>
 *
 * The Node server calls this file every time:
 *   - a visitor submits the membership enquiry form (the enquiry is also saved in
 *     MongoDB, so it shows in the admin panel under Form entries), and
 *   - an admin password-reset code has to be emailed.
 */

/* ---------- SETTINGS (change these) ---------- */
$API_KEY     = 'change-me-to-a-long-random-secret';          // must match MAIL_API_KEY in .env
$DEFAULT_TO  = 'ara.karthika.n@gmail.com';             // used when the request has no valid "to"
$FROM_NAME   = 'Rose Malar Website';
$FROM_EMAIL  = 'no-reply@your-domain.com';                   // an address on the SAME domain as this PHP site
$GOOGLE_SCRIPT_URL = '';                                     // optional: Google Apps Script web app to also log each enquiry in a Sheet

/* ---------- HEADERS ---------- */
header('Content-Type: application/json');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-API-Key');
date_default_timezone_set('Asia/Kolkata');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

function out($ok, $message, $extra = [], $code = 200) {
    http_response_code($code);
    echo json_encode(array_merge(['success' => $ok, 'message' => $message], $extra));
    exit;
}

/* ---------- ONLY OUR SERVER MAY USE THIS ---------- */
$sent = $_SERVER['HTTP_X_API_KEY'] ?? '';
if ($API_KEY === '' || !hash_equals($API_KEY, $sent)) {
    out(false, 'Not allowed', [], 401);
}

$data = json_decode(file_get_contents('php://input'), true);
if (!is_array($data)) {
    out(false, 'Invalid input', [], 400);
}

/* ---------- HELPERS ---------- */
function clean($v, $max = 2000) { return mb_substr(trim((string)($v ?? '')), 0, $max); }
function safe($v) { return htmlspecialchars($v, ENT_QUOTES, 'UTF-8'); }

$to = clean($data['to'] ?? '', 160);
if (!filter_var($to, FILTER_VALIDATE_EMAIL)) { $to = $DEFAULT_TO; }
$type = ($data['type'] ?? 'enquiry') === 'plain' ? 'plain' : 'enquiry';

$headers  = "MIME-Version: 1.0\r\n";
$headers .= "From: $FROM_NAME <$FROM_EMAIL>\r\n";

/* ---------- PLAIN MAIL (admin reset codes) ---------- */
if ($type === 'plain') {
    $subject = clean($data['subject'] ?? '', 200);
    $text    = clean($data['text'] ?? '', 5000);
    if ($subject === '' || $text === '') { out(false, 'Missing subject or text', [], 400); }
    $headers .= "Content-Type: text/plain; charset=UTF-8\r\n";
    $ok = mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $text, $headers);
    out($ok, $ok ? 'Mail sent' : 'Mail failed', ['mail_sent' => $ok]);
}

/* ---------- ENQUIRY FORM (same fields as the website form and the admin panel) ---------- */
$name     = clean($data['name'] ?? '', 120);
$mobile   = clean($data['mobile'] ?? '', 30);
$email    = clean($data['email'] ?? '', 160);
$state    = clean($data['state'] ?? '', 80);
$district = clean($data['district'] ?? '', 80);
$location = clean($data['location'] ?? '', 120);
$interest = clean($data['interest'] ?? '', 60);
$message  = clean($data['message'] ?? '', 2000);
$source   = clean($data['source'] ?? 'Website Form', 60);

if ($name === '' || $mobile === '') {
    out(false, 'Missing required fields', [], 400);
}

$timestamp = date('D, d M Y \a\t h:i A');
$subject   = 'New Enquiry | ' . ($interest !== '' ? $interest : 'General') . ' | ' . $name;

$rows = [
    'Name'               => $name,
    'Mobile'             => $mobile,
    'Email'              => $email,
    'State'              => $state,
    'District'           => $district,
    'Preferred location' => $location,
    'Interested in'      => $interest,
    'Message'            => $message,
    'Source'             => $source,
];
$rowsHtml = '';
foreach ($rows as $label => $value) {
    $rowsHtml .= '<tr><td style="padding:10px 14px;border:1px solid #eadbe6;background:#fbf3f8;font-weight:bold;width:160px;">' . safe($label)
        . '</td><td style="padding:10px 14px;border:1px solid #eadbe6;white-space:pre-wrap;">' . (safe($value) ?: '-') . '</td></tr>';
}

$body = '<!DOCTYPE html><html><body style="margin:0;padding:0;background:#fbf3f8;font-family:Arial,sans-serif;">'
    . '<div style="max-width:600px;margin:auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #eadbe6;">'
    . '<div style="background:#5c1952;padding:28px;text-align:center;color:#ffffff;">'
    . '<div style="font-size:24px;font-weight:bold;">New Membership Enquiry</div>'
    . '<div style="font-size:12px;color:#f1d3ec;margin-top:6px;">' . safe($timestamp) . '</div>'
    . ($interest !== '' ? '<div style="margin-top:10px;background:#7b2a70;padding:6px 12px;border-radius:20px;display:inline-block;font-size:12px;">' . safe($interest) . '</div>' : '')
    . '</div>'
    . '<div style="padding:22px;"><table style="border-collapse:collapse;width:100%;font-size:14px;">' . $rowsHtml . '</table></div>'
    . '<div style="text-align:center;padding:6px 20px 24px;">'
    . '<a href="tel:' . safe($mobile) . '" style="background:#5c1952;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;margin:5px;display:inline-block;">Call</a>'
    . '<a href="https://wa.me/' . preg_replace('/\D/', '', $mobile) . '" style="background:#16a34a;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;margin:5px;display:inline-block;">WhatsApp</a>'
    . '</div>'
    . '<div style="text-align:center;color:#79647a;font-size:12px;padding:0 20px 20px;">Also saved in the Rose Malar admin panel (Form entries).</div>'
    . '</div></body></html>';

$headers .= "Content-Type: text/html; charset=UTF-8\r\n";
if (filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $headers .= "Reply-To: $email\r\n";
}

$mailSent = mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $body, $headers);

/* ---------- OPTIONAL: ALSO LOG IN A GOOGLE SHEET ---------- */
$sheetSent = false;
if ($GOOGLE_SCRIPT_URL !== '') {
    $ch = curl_init($GOOGLE_SCRIPT_URL);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
        'name' => $name, 'mobile' => $mobile, 'email' => $email, 'state' => $state, 'district' => $district,
        'location' => $location, 'interest' => $interest, 'message' => $message, 'source' => $source,
    ]));
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    $res  = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $sheetSent = $res !== false && $code >= 200 && $code < 400;
}

out($mailSent || $sheetSent, ($mailSent || $sheetSent) ? 'Enquiry sent' : 'Mail and Sheet both failed', [
    'mail_sent'  => $mailSent,
    'sheet_sent' => $sheetSent,
]);
