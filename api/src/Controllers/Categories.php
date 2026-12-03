<?php
declare(strict_types=1);

final class Categories
{
    /** GET /categories */
    public static function index(): array
    {
        Auth::user();
        $rows = Db::all(
            'SELECT c.id, c.name, COUNT(p.id) AS product_count
             FROM categories c LEFT JOIN products p ON p.category_id = c.id
             GROUP BY c.id ORDER BY c.name COLLATE NOCASE'
        );
        return ['data' => array_map(fn ($r) => ['id' => (int) $r['id'], 'name' => $r['name'], 'product_count' => (int) $r['product_count']], $rows)];
    }

    /** POST /categories {name} */
    public static function store(): never
    {
        Auth::admin();
        $name = v_string(request_body(), 'name', 'Category name', true, 60);
        if (Db::value('SELECT 1 FROM categories WHERE name = ?', [$name]) !== null) {
            throw new HttpError(409, "A category named \"$name\" already exists.");
        }
        $id = Db::insert('INSERT INTO categories (name) VALUES (?)', [$name]);
        json_response(['data' => ['id' => $id, 'name' => $name, 'product_count' => 0]], 201);
    }

    /** DELETE /categories/{id} — products in it become uncategorized */
    public static function destroy(array $params): array
    {
        Auth::admin();
        if (Db::run('DELETE FROM categories WHERE id = ?', [(int) $params['id']])->rowCount() === 0) {
            throw new HttpError(404, 'Category not found.');
        }
        return ['ok' => true];
    }
}
