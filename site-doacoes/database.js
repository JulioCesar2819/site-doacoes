const { Pool } = require('pg');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
});

pool.on('error', (err, client) => {
    console.error('Erro inesperado na conexão com o banco:', err);
    process.exit(-1);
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
            .catch(err => {
                console.error('Erro no db.get:', err.message);
                callback(err, null);
            });
    },
    all: (sql, params, callback) => {
        dbQuery(sql, params)
            .then(res => callback(null, res.rows))
            .catch(err => {
                console.error('Erro no db.all:', err.message);
                callback(err, null);
            });
    },
    run: (sql, params, callback) => {
        dbQuery(sql, params)
            .then(res => {
                if (callback) callback(null);
            })
            .catch(err => {
                console.error('Erro no db.run:', err.message);
                if (callback) callback(err, null);
            });
    },
    serialize: (cb) => cb(),
    close: () => pool.end()
};

function criarTabelas() {
    console.log('Criando tabelas...');

    db.run(`
        CREATE TABLE IF NOT EXISTS usuarios (
            id SERIAL PRIMARY KEY,
            nome TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            senha TEXT NOT NULL,
            dataCadastro TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `, [], (err) => {
        if (err) {
            console.error('Erro criando tabela usuarios:', err.message);
        } else {
            console.log('Tabela usuarios criada/validada.');
        }
    });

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
    `, [], (err) => {
        if (err) {
            console.error('Erro criando tabela doacoes:', err.message);
        } else {
            console.log('Tabela doacoes criada/validada.');
        }
    });
}

pool.on('connect', () => {
    console.log('Conectado ao PostgreSQL!');
    criarTabelas();
});

setTimeout(() => {
    if (!process.env.DATABASE_URL) {
        console.error('ERRO CRÍTICO: DATABASE_URL não está definida!');
    } else {
        console.log('Tentando conectar ao banco...');
    }
}, 3000);

module.exports = db;