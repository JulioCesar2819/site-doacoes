const { Pool } = require('pg');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL
});

async function dbQuery(text, params) {
    const client = await pool.connect();
    try {
        const res = await client.query(text, params);
        return res;
    } finally {
        client.release();
    }
}

const db = {
    get: (sql, params, callback) => {
        dbQuery(sql, params)
            .then(res => callback(null, res.rows[0] || null))
            .catch(err => callback(err, null));
    },
    all: (sql, params, callback) => {
        dbQuery(sql, params)
            .then(res => callback(null, res.rows))
            .catch(err => callback(err, null));
    },
    run: (sql, params, callback) => {
        dbQuery(sql, params)
            .then(res => {
                if (callback) callback(null);
            })
            .catch(err => {
                if (callback) callback(err, null);
            });
    },
    serialize: (cb) => cb(),
    close: () => pool.end()
};

function criarTabelas() {
    db.run(`
        CREATE TABLE IF NOT EXISTS usuarios (
            id SERIAL PRIMARY KEY,
            nome TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            senha TEXT NOT NULL,
            dataCadastro TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS doacoes (
            id SERIAL PRIMARY KEY,
            descricao TEXT NOT NULL,
            postador TEXT NOT NULL,
            postadorId INTEGER,
            imagemPath TEXT,
            dataCriacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (postadorId) REFERENCES usuarios(id)
        )
    `);
}

criarTabelas();

module.exports = db;