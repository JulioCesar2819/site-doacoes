const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('./database');
const upload = require('./upload');

const router = express.Router();

router.post('/', upload.single('imagem'), async (req, res) => {
    const token = req.headers['authorization']?.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ erro: 'Token necessário' });
    }
    
    try {
        const usuario = jwt.verify(token, process.env.JWT_SECRET || 'segredo-padrao');
        req.usuario = usuario;
    } catch {
        return res.status(403).json({ erro: 'Token inválido' });
    }
    
    const { descricao } = req.body;
    
    const imagemPath = req.file ? req.file.path : null;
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

router.get('/', async (req, res) => {
    try {
        const { rows } = await db.query(
            'SELECT * FROM doacoes ORDER BY dataCriacao DESC'
        );

        const doacoes = rows.map(row => ({
            id: row.id,
            descricao: row.descricao,
            postador: row.postador,
            imagemPath: row.imagemPath,
            data: row.dataCriacao ? new Date(row.dataCriacao).toLocaleDateString('pt-BR') : 'Data não disponível'
        }));

        res.json(doacoes);
    } catch (erro) {
        console.error('Erro ao buscar doações:', erro);
        res.status(500).json({ erro: erro.message });
    }
});

module.exports = router;