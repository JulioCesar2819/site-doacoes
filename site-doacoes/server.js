const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const cors = require('cors');
const authRoutes = require('./auth');

const app = express();
const PORT = process.env.PORT || 3000;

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

app.post('/api/doacoes', upload.single('imagem'), verificarToken, async (req, res) => {
    const { descricao } = req.body;
    const imagemPath = req.file ? req.file.filename : null;
    const postadorId = req.usuario.id;
    const postador = req.usuario.nome;

    if (!descricao) {
        return res.status(400).json({ erro: 'Descrição é obrigatória' });
    }

    try {
        await db.run(
            'INSERT INTO doacoes (descricao, postador, postadorId, imagemPath) VALUES ($1, $2, $3, $4)',
            [descricao, postador, postadorId, imagemPath]
        );

        const novaDoacao = await db.run(
            'SELECT id FROM doacoes ORDER BY dataCriacao DESC LIMIT 1'
        );

        const doacaoInserida = await db.get(
            'SELECT * FROM doacoes ORDER BY dataCriacao DESC LIMIT 1'
        );

        res.status(201).json({
            id: doacaoInserida.id,
            descricao: doacaoInserida.descricao,
            postador: doacaoInserida.postador,
            postadorId: doacaoInserida.postadorId,
            imagemPath: doacaoInserida.imagemPath,
            data: new Date(doacaoInserida.dataCriacao).toISOString()
        });

    } catch (erro) {
        console.error('Erro ao postar doação:', erro);
        res.status(500).json({ erro: erro.message });
    }
});

app.get('/api/doacoes', async (req, res) => {
    try {
        const rows = await db.all('SELECT * FROM doacoes ORDER BY dataCriacao DESC');
        
        const doacoes = rows.map(row => ({
            id: row.id,
            descricao: row.descricao,
            postador: row.postador,
            imagemPath: row.imagemPath,
            data: new Date(row.dataCriacao).toLocaleDateString('pt-BR')
        }));
        
        res.json(doacoes);
    } catch (erro) {
        console.error('Erro ao listar doações:', erro);
        res.status(500).json({ erro: erro.message });
    }
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});