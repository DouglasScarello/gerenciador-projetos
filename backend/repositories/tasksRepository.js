const { pool } = require('../db');

const tasksRepository = {
    async create(title, description, status, projectId, priority = 'none', label = 'feature', dueDate = null, dbClient = null) {
        const client = dbClient || pool;
        const taskTitle = title || description || 'Sem título';
        const taskDesc = description !== undefined ? description : null;
        const { rows } = await client.query(
            'INSERT INTO tasks(title, description, status, priority, label, due_date, project_id) VALUES($1, $2, $3, $4, $5, $6, $7) RETURNING *',
            [taskTitle, taskDesc, status || 'todo', priority || 'none', label || 'feature', dueDate || null, projectId]
        );
        return rows[0];
    },

    async findByProject(projectId) {
        const { rows } = await pool.query(
            'SELECT * FROM tasks WHERE project_id = $1 ORDER BY created_at DESC',
            [projectId]
        );
        return rows;
    },

    // Mapa fixo campo-da-API -> coluna. O nome da coluna NUNCA vem do input:
    // só chaves presentes aqui entram no SQL, o valor vai sempre parametrizado.
    COLUNAS_ATUALIZAVEIS: {
        title: 'title',
        description: 'description',
        status: 'status',
        priority: 'priority',
        label: 'label',
        dueDate: 'due_date'
    },

    async update(taskId, fields, userId) {
        const sets = [];
        const valores = [];

        for (const [campo, coluna] of Object.entries(tasksRepository.COLUNAS_ATUALIZAVEIS)) {
            if (!Object.prototype.hasOwnProperty.call(fields, campo)) continue;
            valores.push(fields[campo]);
            sets.push(`${coluna} = $${valores.length}`);
        }

        if (sets.length === 0) return undefined;

        valores.push(taskId);
        const idxId = valores.length;
        valores.push(userId);
        const idxDono = valores.length;

        const { rows } = await pool.query(
            `UPDATE tasks t
       SET ${sets.join(', ')}
       FROM projects p
       WHERE t.id = $${idxId} AND t.project_id = p.id AND p.owner_id = $${idxDono}
       RETURNING t.*`,
            valores
        );
        return rows[0];
    },

    async delete(taskId, userId) {
        const { rowCount } = await pool.query(
            'DELETE FROM tasks t USING projects p WHERE t.id = $1 AND t.project_id = p.id AND p.owner_id = $2',
            [taskId, userId]
        );
        return rowCount > 0;
    },

    async findById(taskId) {
        const { rows } = await pool.query('SELECT * FROM tasks WHERE id = $1', [taskId]);
        return rows[0];
    }
};

module.exports = tasksRepository;
