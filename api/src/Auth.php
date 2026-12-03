<?php
declare(strict_types=1);

final class Auth
{
    private static ?array $user = null;

    public static function login(string $username, string $password): array
    {
        $user = Db::one('SELECT * FROM users WHERE username = ?', [strtolower($username)]);
        // Verify against a dummy hash when the user doesn't exist, so response time doesn't reveal valid usernames.
        $hash = $user['password_hash'] ?? password_hash('not-a-real-password', PASSWORD_DEFAULT);
        if (!password_verify($password, $hash) || $user === null) {
            throw new HttpError(401, 'Incorrect username or password.');
        }

        global $config;
        $token = bin2hex(random_bytes(32));
        $expires = date('Y-m-d H:i:s', time() + 86400 * $config['session_days']);
        Db::run('DELETE FROM sessions WHERE expires_at <= ?', [now()]);
        Db::run(
            'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
            [hash('sha256', $token), $user['id'], $expires, now()]
        );
        return ['token' => $token, 'user' => self::publicUser($user)];
    }

    public static function logout(): void
    {
        $token = self::bearerToken();
        if ($token !== null) {
            Db::run('DELETE FROM sessions WHERE token_hash = ?', [hash('sha256', $token)]);
        }
    }

    /** Returns the signed-in user or responds 401. */
    public static function user(): array
    {
        if (self::$user !== null) {
            return self::$user;
        }
        $token = self::bearerToken();
        if ($token === null) {
            throw new HttpError(401, 'Please sign in.');
        }
        $user = Db::one(
            'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
            [hash('sha256', $token), now()]
        );
        if ($user === null) {
            throw new HttpError(401, 'Your session has expired. Please sign in again.');
        }
        return self::$user = self::publicUser($user);
    }

    /** Returns the signed-in user if they are an admin, otherwise responds 403. */
    public static function admin(): array
    {
        $user = self::user();
        if ($user['role'] !== 'admin') {
            throw new HttpError(403, 'Only admins can do this.');
        }
        return $user;
    }

    public static function publicUser(array $user): array
    {
        return [
            'id' => (int) $user['id'],
            'name' => $user['name'],
            'username' => $user['username'],
            'role' => $user['role'],
        ];
    }

    private static function bearerToken(): ?string
    {
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
        if ($header === '' && function_exists('getallheaders')) {
            foreach (getallheaders() as $name => $value) {
                if (strcasecmp($name, 'Authorization') === 0) {
                    $header = $value;
                }
            }
        }
        return preg_match('/^Bearer\s+([a-f0-9]{64})$/i', trim($header), $m) ? strtolower($m[1]) : null;
    }
}
