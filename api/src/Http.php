<?php
declare(strict_types=1);

/** An error that should be returned to the client as JSON with the given HTTP status. */
final class HttpError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

function json_response(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    exit;
}

function request_body(): array
{
    static $body = null;
    if ($body === null) {
        $raw = file_get_contents('php://input') ?: '';
        $body = $raw === '' ? [] : json_decode($raw, true);
        if (!is_array($body)) {
            throw new HttpError(400, 'Request body must be valid JSON.');
        }
    }
    return $body;
}

function query(string $key, string $default = ''): string
{
    $value = $_GET[$key] ?? $default;
    return is_string($value) ? trim($value) : $default;
}

function now(): string
{
    return date('Y-m-d H:i:s');
}

// ---------- Validation helpers: each throws a 422 with a message the UI can show as-is ----------

function v_string(array $data, string $key, string $label, bool $required = true, int $max = 120): ?string
{
    $value = $data[$key] ?? null;
    if ($value === null || (is_string($value) && trim($value) === '')) {
        if ($required) {
            throw new HttpError(422, "$label is required.");
        }
        return null;
    }
    if (!is_scalar($value) || is_bool($value)) {
        throw new HttpError(422, "$label must be text.");
    }
    $value = trim((string) $value);
    if (strlen($value) > $max) {
        throw new HttpError(422, "$label must be at most $max characters.");
    }
    return $value;
}

function v_int(array $data, string $key, string $label, int $min = 0, ?int $max = null, ?int $default = null): int
{
    $value = $data[$key] ?? null;
    if ($value === null || $value === '') {
        if ($default !== null) {
            return $default;
        }
        throw new HttpError(422, "$label is required.");
    }
    if (is_string($value) && preg_match('/^-?\d+$/', trim($value))) {
        $value = (int) trim($value);
    } elseif (is_float($value) && floor($value) === $value) {
        $value = (int) $value;
    }
    if (!is_int($value)) {
        throw new HttpError(422, "$label must be a whole number.");
    }
    if ($value < $min) {
        throw new HttpError(422, "$label must be at least $min.");
    }
    if ($max !== null && $value > $max) {
        throw new HttpError(422, "$label must be at most $max.");
    }
    return $value;
}

function v_money(array $data, string $key, string $label, ?float $default = null): float
{
    $value = $data[$key] ?? null;
    if ($value === null || $value === '') {
        if ($default !== null) {
            return $default;
        }
        throw new HttpError(422, "$label is required.");
    }
    if (!is_numeric($value)) {
        throw new HttpError(422, "$label must be a number.");
    }
    $amount = round((float) $value, 2);
    if ($amount < 0) {
        throw new HttpError(422, "$label cannot be negative.");
    }
    if ($amount > 1_000_000_000) {
        throw new HttpError(422, "$label is too large.");
    }
    return $amount;
}

function v_date(string $value, string $label): string
{
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    if ($date === false || $date->format('Y-m-d') !== $value) {
        throw new HttpError(422, "$label must be a date in YYYY-MM-DD format.");
    }
    return $value;
}

/** Reads ?from=&to= (inclusive dates) and returns [from, to, startTimestamp, endTimestampExclusive]. */
function date_range(int $defaultDays = 30): array
{
    $to = query('to') !== '' ? v_date(query('to'), 'End date') : date('Y-m-d');
    $from = query('from') !== ''
        ? v_date(query('from'), 'Start date')
        : (new DateTimeImmutable($to))->modify('-' . ($defaultDays - 1) . ' days')->format('Y-m-d');
    if ($from > $to) {
        throw new HttpError(422, 'Start date must be on or before the end date.');
    }
    if ((new DateTimeImmutable($from))->diff(new DateTimeImmutable($to))->days > 366) {
        throw new HttpError(422, 'Pick a date range of one year or less.');
    }
    $endExclusive = (new DateTimeImmutable($to))->modify('+1 day')->format('Y-m-d 00:00:00');
    return [$from, $to, "$from 00:00:00", $endExclusive];
}
