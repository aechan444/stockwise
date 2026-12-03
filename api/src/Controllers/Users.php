<?php
declare(strict_types=1);

final class Users
{
    /** GET /users */
    public static function index(): array
    {
        Auth::admin();
        $rows = Db::all(
            'SELECT u.id, u.name, u.username, u.role, u.created_at,
                    (SELECT COUNT(*) FROM sales s WHERE s.user_id = u.id) AS sales_count
             FROM users u ORDER BY u.role, u.name COLLATE NOCASE'
        );
        return ['data' => array_map(fn ($r) => Auth::publicUser($r) + [
            'created_at' => $r['created_at'],
            'sales_count' => (int) $r['sales_count'],
        ], $rows)];
    }

    /** POST /users {name, username, password, role} */
    public static function store(): never
    {
        Auth::admin();
        $body = request_body();
        $name = v_string($body, 'name', 'Name', true, 80);
        $username = strtolower(v_string($body, 'username', 'Username', true, 40));
        if (!preg_match('/^[a-z0-9._-]{3,40}$/', $username)) {
            throw new HttpError(422, 'Username must be 3 to 40 letters, numbers, dots, dashes or underscores.');
        }
        $password = $body['password'] ?? '';
        if (!is_string($password) || strlen($password) < 8) {
            throw new HttpError(422, 'Password must be at least 8 characters.');
        }
        $role = $body['role'] ?? 'staff';
        if (!in_array($role, ['admin', 'staff'], true)) {
            throw new HttpError(422, 'Role must be admin or staff.');
        }
        if (Db::value('SELECT 1 FROM users WHERE username = ?', [$username]) !== null) {
            throw new HttpError(409, "The username \"$username\" is already taken.");
        }
        $now = now();
        $id = Db::insert(
            'INSERT INTO users (name, username, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)',
            [$name, $username, password_hash($password, PASSWORD_DEFAULT), $role, $now]
        );
        json_response(['data' => ['id' => $id, 'name' => $name, 'username' => $username, 'role' => $role, 'created_at' => $now, 'sales_count' => 0]], 201);
    }

    /** DELETE /users/{id} — sales they recorded are kept */
    public static function destroy(array $params): array
    {
        $me = Auth::admin();
        $id = (int) $params['id'];
        if ($id === $me['id']) {
            throw new HttpError(422, "You can't delete your own account.");
        }
        $user = Db::one('SELECT role FROM users WHERE id = ?', [$id]);
        if ($user === null) {
            throw new HttpError(404, 'User not found.');
        }
        if ($user['role'] === 'admin' && (int) Db::value("SELECT COUNT(*) FROM users WHERE role = 'admin'") <= 1) {
            throw new HttpError(422, 'StockWise needs at least one admin.');
        }
        Db::run('DELETE FROM users WHERE id = ?', [$id]);
        return ['ok' => true];
    }
}
