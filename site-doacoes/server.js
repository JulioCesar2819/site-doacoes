const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const cors = require('cors');
const authRoutes = require('./auth');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(cors());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const nomeUnico = Date.now() + '-' + file.originalname;
        cb(null, nomeUnico);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Apenas imagens são permitidas'));
        }
    }
});

function verificarToken(req, res, next) {
    const token = req.headers['authorization']?.split(' ')[1];
    if (!token) {
        return res.status(401).json({ erro: 'Token necessário' });
    }
    try {
        const jwt = require('jsonwebtoken');
        const usuario = jwt.verify(token, process.env.JWT_SECRET || 'segredo-padrao');
        req.usuario = usuario;
        next();
    } catch {
        return res.status(403).json({ erro: 'Token inválido' });
    }
}

app.use('/api/auth', authRoutes);

app.post('/api/doacoes', upload.single('imagem'), verificarToken, (req, res) => {
    const { descricao } = req.body;
    const imagemPath = req.file ? req.file.filename : null;
    const postadorId = req.usuario.id;
    const postador = req.usuario.nome;

    if (!descricao) {
        return res.status(400).json({ erro: 'Descrição é obrigatória' });
    }

    db.run(
        'INSERT INTO doacoes (descricao, postador, postadorId, imagemPath) VALUES (?, ?, ?, ?)',
        [descricao, postador, postadorId, imagemPath],
        function (err) {
            if (err) {
                return res.status(500).json({ erro: err.message });
            }
            res.status(201).json({
                id: this.lastID,
                descricao,
                postador,
                postadorId,
                imagemPath,
                data: new Date().toISOString()
            });
        }
    );
});

app.get('/api/doacoes', (req, res) => {
    db.all('SELECT * FROM doacoes ORDER BY dataCriacao DESC', [], (err, rows) => {
        if (err) {
            return res.status(500).json({ erro: err.message });
        }
        const doacoes = rows.map(row => ({
            id: row.id,
            descricao: row.descricao,
            postador: row.postador,
            imagemPath: row.imagemPath,
            data: new Date(row.dataCriacao).toLocaleDateString('pt-BR')
        }));
        res.json(doacoes);
    });
});

app.use(express.static(path.join(__dirname, 'public')));

db.serialize(() => {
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
});

app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});