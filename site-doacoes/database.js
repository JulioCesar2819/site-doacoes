var { Pool } = require('pg');

var pool = new Pool({
    connectionString: process.env.DATABASE_URL
});

async function dbQuery(text, params) {
    var client = await pool.connect();
    try {
        var res = await client.query(text, params);
        return res;
    } finally {
        client.release();
    }
}

var db = {
    get: function(sql, params, callback) {
        dbQuery(sql, params)
            .then(function(res) { callback(null, res.rows[0] || null); })
            .catch(function(err) { callback(err, null); });
    },
    all: function(sql, params, callback) {
        dbQuery(sql, params)
            .then(function(res) { callback(null, res.rows); })
            .catch(function(err) { callback(err, null); });
    },
    run: function(sql, params, callback) {
        dbQuery(sql, params)
            .then(function(res) {
                if (callback) callback(null, res.rows[0] || res);
            })
            .catch(function(err) {
                if (callback) callback(err, null);
            });
    },
    query: async function(sql, params) {
        return await dbQuery(sql, params);
    },
    serialize: function(cb) { cb(); },
    close: function() { return pool.end(); }
};

async function criarTabelas() {
    try {
        await dbQuery('CREATE TABLE IF NOT EXISTS usuarios (id SERIAL PRIMARY KEY, nome TEXT NOT NULL, email TEXT UNIQUE NOT NULL, senha TEXT NOT NULL, dataCadastro TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
        console.log('Tabela usuarios OK');
        
        await dbQuery('CREATE TABLE IF NOT EXISTS doacoes (id SERIAL PRIMARY KEY, descricao TEXT NOT NULL, postador TEXT NOT NULL, postadorId INTEGER, imagemPath TEXT, dataCriacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (postadorId) REFERENCES usuarios(id))');
        console.log('Tabela doacoes OK');
    } catch (err) {
        console.error('Erro ao criar tabelas:', err.message);
    }
}

criarTabelas();

module.exports = db;