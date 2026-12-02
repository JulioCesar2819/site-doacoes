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

    // Usa um bloco PL/pgSQL para garantir que as tabelas são criadas sem erro
    dbQuery(`
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'usuarios') THEN
                CREATE TABLE usuarios (
                    id SERIAL PRIMARY KEY,
                    nome TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    senha TEXT NOT NULL,
                    dataCadastro TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
                RAISE NOTICE 'Tabela usuarios criada.';
            ELSE
                RAISE NOTICE 'Tabela usuarios já existe.';
            END IF;
        END $$;
    `).then(() => {
        console.log('Tabela usuarios OK.');
    }).catch(err => {
        console.error('Erro criando tabela usuarios:', err.message);
    });

    dbQuery(`
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'doacoes') THEN
                CREATE TABLE doacoes (
                    id SERIAL PRIMARY KEY,
                    descricao TEXT NOT NULL,
                    postador TEXT NOT NULL,
                    postadorId INTEGER,
                    imagemPath TEXT,
                    dataCriacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (postadorId) REFERENCES usuarios(id)
                );
                RAISE NOTICE 'Tabela doacoes criada.';
            ELSE
                RAISE NOTICE 'Tabela doacoes já existe.';
            END IF;
        END $$;
    `).then(() => {
        console.log('Tabela doacoes OK.');
    }).catch(err => {
        console.error('Erro criando tabela doacoes:', err.message);
    });
}

pool.on('connect', () => {
    console.log('Conectado ao PostgreSQL!');
    criarTabelas();
});

setTimeout(() => {
    if (!process.env.DATABASE_URL) {
        console.error('ERRO: DATABASE_URL não está definida!');
    } else {
        console.log('Conectando ao banco...');
    }
}, 2000);

module.exports = db;