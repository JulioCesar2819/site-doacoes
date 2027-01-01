const { Pool } = require('pg');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
});

pool.on('error', (err, client) => {
    console.error('Erro inesperado na conexão com o banco:', err);
    process.exit(-1);
});

const db = {
    get: (sql, params, callback) => {
        pool.query(sql, params)
            .then(res => {
                try {
                    callback(null, res.rows[0] || null);
                } catch (e) {
                    callback(e, null);
                }
            })
            .catch(err => {
                console.error('Erro no db.get:', err.message);
                callback(err, null);
            });
    },
    all: (sql, params, callback) => {
        pool.query(sql, params)
            .then(res => {
                try {
                    callback(null, res.rows);
                } catch (e) {
                    callback(e, null);
                }
            })
            .catch(err => {
                console.error('Erro no db.all:', err.message);
                callback(err, null);
            });
    },
    run: (sql, params, callback) => {
        pool.query(sql, params)
            .then(res => {
                try {
                    if (callback) callback(null, res);
                } catch (e) {
                    if (callback) callback(e, null);
                }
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

    pool.query(`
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

    pool.query(`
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

    pool.query(`
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'acessos') THEN
                CREATE TABLE acessos (
                    id SERIAL PRIMARY KEY,
                    nome TEXT NOT NULL,
                    email TEXT NOT NULL,
                    dataAcesso TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
                RAISE NOTICE 'Tabela acessos criada.';
            ELSE
                RAISE NOTICE 'Tabela acessos já existe.';
            END IF;
        END $$;
    `).then(() => {
        console.log('Tabela acessos OK.');
    }).catch(err => {
        console.error('Erro criando tabela acessos:', err.message);
    });
}

pool.on('connect', () => {
    console.log('Conectado ao PostgreSQL!');
    criarTabelas();
});

module.exports = db;