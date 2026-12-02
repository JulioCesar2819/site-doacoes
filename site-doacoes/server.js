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

const uploadDir = process.env.UPLOADS_DIR || path.join(__dirname, 'uploads');

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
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

app.use('/uploads', express.static(uploadDir));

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

app.post('/api/doacoes', async (req, res) => {
    // Verificar token ANTES do multer
    const token = req.headers['authorization']?.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ erro: 'Token necessário' });
    }
    
    try {
        const jwt = require('jsonwebtoken');
        const usuario = jwt.verify(token, process.env.JWT_SECRET || 'segredo-padrao');
        req.usuario = usuario;
    } catch {
        return res.status(403).json({ erro: 'Token inválido' });
    }
    
    // Agora faz o upload
    upload.single('imagem')(req, res, async (err) => {
        if (err) {
            return res.status(400).json({ erro: err.message });
        }
        
        const { descricao } = req.body;
        const imagemPath = req.file ? req.file.filename : null;
        const postadorId = req.usuario.id;
        const postador = req.usuario.nome;

        if (!descricao) {
            return res.status(400).json({ erro: 'Descrição é obrigatória' });
        }

        try {
            const result = await db.query(
                'INSERT INTO doacoes (descricao, postador, postadorId, imagemPath) VALUES ($1, $2, $3, $4) RETURNING *',
                [descricao, postador, postadorId, imagemPath]
            );

            const doacao = result.rows[0];
            res.status(201).json({
                id: doacao.id,
                descricao: doacao.descricao,
                postador: doacao.postador,
                postadorId: doacao.postadorId,
                imagemPath: doacao.imagemPath,
                data: new Date().toISOString()
            });
        } catch (erro) {
            console.error('Erro ao criar doação:', erro);
            res.status(500).json({ erro: erro.message });
        }
    });
});

app.get('/api/doacoes', async (req, res) => {
    try {
        const { rows } = await db.query(
            'SELECT * FROM doacoes ORDER BY dataCriacao DESC'
        );

        const doacoes = rows.map(row => ({
            id: row.id,
            descricao: row.descricao,
            postador: row.postador,
            imagemPath: row.imagemPath,
            data: new Date(row.dataCriacao).toLocaleDateString('pt-BR')
        }));

        res.json(doacoes);
    } catch (erro) {
        console.error('Erro ao buscar doações:', erro);
        res.status(500).json({ erro: erro.message });
    }
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});