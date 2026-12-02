const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('./database');
const cors = require('cors');
const cloudinary = require('./cloudinary');
const authRoutes = require('./auth');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

const storage = multer.memoryStorage();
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
        return res.status(401).json({ erro: 'Token de autenticação necessário' });
    }

    try {
        const usuarioDecodificado = require('jsonwebtoken').verify(
            token,
            process.env.JWT_SECRET || 'segredo-padrao-mudou-no-deploy'
        );
        req.usuario = usuarioDecodificado;
        next();
    } catch (erro) {
        return res.status(403).json({ erro: 'Token inválido ou expirado' });
    }
}

app.use('/api/auth', authRoutes);

app.post('/api/doacoes', upload.single('imagem'), verificarToken, (req, res) => {
    const { descricao } = req.body;
    const postadorId = req.usuario.id;
    const postador = req.usuario.nome;

    if (!descricao) {
        return res.status(400).json({ erro: 'Descrição é obrigatória' });
    }

    if (req.file) {
        console.log('Fazendo upload para Cloudinary...');
        const uploadStream = cloudinary.uploader.upload_stream(
            { folder: 'doacoes' },
            (error, result) => {
                if (error) {
                    console.error('❌ Erro Cloudinary:', error);
                    return res.status(500).json({ erro: 'Erro ao fazer upload da imagem' });
                }
                console.log('✅ Upload Cloudinary sucesso:', result.secure_url);

                db.run(
                    'INSERT INTO doacoes (descricao, postador, postadorId, imagemPath) VALUES ($1, $2, $3, $4) RETURNING id',
                    [descricao, postador, postadorId, result.secure_url],
                    function (err) {
                        if (err) {
                            console.error('Erro ao salvar doação:', err.message);
                            return res.status(500).json({ erro: 'Erro ao salvar doação' });
                        }
                        res.status(201).json({
                            id: this.lastID,
                            descricao,
                            postador,
                            postadorId,
                            imagemPath: result.secure_url,
                            data: new Date().toISOString()
                        });
                    }
                );
            }
        );
        uploadStream.end(req.file.buffer);
    } else {
        console.log('Salvando doação sem imagem...');
        db.run(
            'INSERT INTO doacoes (descricao, postador, postadorId, imagemPath) VALUES ($1, $2, $3, $4) RETURNING id',
            [descricao, postador, postadorId, null],
            function (err) {
                if (err) {
                    console.error('Erro ao salvar doação:', err.message);
                    return res.status(500).json({ erro: 'Erro ao salvar doação' });
                }
                res.status(201).json({
                    id: this.lastID,
                    descricao,
                    postador,
                    postadorId,
                    imagemPath: null,
                    data: new Date().toISOString()
                });
            }
        );
    }
});

app.get('/api/doacoes', (req, res) => {
    db.all('SELECT * FROM doacoes ORDER BY dataCriacao DESC', [], (err, rows) => {
        if (err) {
            console.error('Erro ao buscar doações:', err.message);
            return res.status(500).json({ erro: 'Erro ao buscar doações' });
        }
        const doacoes = (rows || []).map(row => ({
            id: row.id,
            descricao: row.descricao,
            postador: row.postador,
            imagemPath: row.imagemPath,
            data: row.datacriacao ? new Date(row.datacriacao).toLocaleDateString('pt-BR') : 'Data não disponível'
        }));
        res.json(doacoes);
    });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});