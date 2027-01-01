const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cloudinary = require('./cloudinary');
const db = require('./database');
const rateLimit = require('express-rate-limit');

const router = express.Router();

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Muitas tentativas. Tente novamente em 15 minutos.'
});

router.post('/cadastro', async (req, res) => {
    const { nome, email, senha } = req.body;

    console.log('Tentando cadastro:', { nome, email });

    if (!nome || !email || !senha) {
        return res.status(400).json({ erro: 'Nome, email e senha são obrigatórios' });
    }
    if (senha.length < 6) {
        return res.status(400).json({ erro: 'A senha deve ter pelo menos 6 caracteres' });
    }

    try {
        console.log('Verificando usuário existente...');
        const usuarioExistente = await dbGet('SELECT * FROM usuarios WHERE email = $1', [email]);

        if (usuarioExistente) {
            console.log('Usuário já existe');
            return res.status(409).json({ erro: 'Este email já está cadastrado' });
        }

        console.log('Criptografando senha...');
        const salt = await bcrypt.genSalt(10);
        const senhaCriptografada = await bcrypt.hash(senha, salt);

        console.log('Inserindo no banco...');
        const result = await dbRun('INSERT INTO usuarios (nome, email, senha) VALUES ($1, $2, $3) RETURNING id', [nome, email, senhaCriptografada]);

        console.log('Criando token...');
        const token = jwt.sign(
            { id: result.rows[0].id, email, nome },
            process.env.JWT_SECRET || 'segredo-padrao-mudou-no-deploy',
            { expiresIn: '7d' }
        );

        console.log('Cadastro concluído com sucesso');
        res.status(201).json({
            mensagem: 'Usuário cadastrado com sucesso!',
            token,
            usuario: { id: result.rows[0].id, nome, email }
        });

    } catch (erro) {
        console.error('Erro no cadastro:', erro.message);
        console.error('Stack:', erro.stack);
        res.status(500).json({ erro: 'Erro no servidor' });
    }
});

router.post('/login', loginLimiter, async (req, res) => {
    const { email, senha } = req.body;

    if (!email || !senha) {
        return res.status(400).json({ erro: 'Email e senha são obrigatórios' });
    }

    try {
        const usuario = await dbGet('SELECT * FROM usuarios WHERE email = $1', [email]);

        if (!usuario) {
            return res.status(401).json({ erro: 'Email ou senha incorretos' });
        }

        const senhasIguais = await bcrypt.compare(senha, usuario.senha);
        if (!senhasIguais) {
            return res.status(401).json({ erro: 'Email ou senha incorretos' });
        }

        const token = jwt.sign(
            { id: usuario.id, email: usuario.email, nome: usuario.nome },
            process.env.JWT_SECRET || 'segredo-padrao-mudou-no-deploy',
            { expiresIn: '7d' }
        );

        res.json({
            mensagem: 'Login realizado com sucesso!',
            token,
            usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email }
        });

    } catch (erro) {
        console.error('Erro no login:', erro.message);
        res.status(500).json({ erro: 'Erro no servidor' });
    }
});

router.get('/perfil', verificarToken, (req, res) => {
    res.json({
        id: req.usuario.id,
        nome: req.usuario.nome,
        email: req.usuario.email
    });
});

router.get('/meus-itens', verificarToken, async (req, res) => {
    try {
        const result = await dbAll('SELECT * FROM doacoes WHERE postadorId = $1 ORDER BY dataCriacao DESC', [req.usuario.id]);
        const doacoes = (result || []).map(row => ({
            id: row.id,
            descricao: row.descricao,
            postador: row.postador,
            imagemPath: row.imagemPath,
            data: new Date(row.dataCriacao).toLocaleDateString('pt-BR')
        }));
        res.json(doacoes);
    } catch (erro) {
        console.error('Erro ao buscar meus itens:', erro.message);
        res.status(500).json({ erro: 'Erro no servidor' });
    }
});

router.delete('/meus-itens/:id', verificarToken, async (req, res) => {
    const id = req.params.id;

    try {
        const doacao = await dbGet('SELECT * FROM doacoes WHERE id = $1 AND postadorId = $2', [id, req.usuario.id]);

        if (!doacao) {
            return res.status(404).json({ erro: 'Item não encontrado ou você não é o dono' });
        }

        if (doacao.imagemPath) {
            try {
                const parts = doacao.imagemPath.split('/');
                const publicId = parts[parts.length - 1].split('.')[0];
                cloudinary.uploader.destroy(`doacoes/${publicId}`, (error) => {
                    if (error) console.error('Erro ao remover imagem do Cloudinary:', error);
                });
            } catch (e) {
                console.error('Erro ao processar imagem para remoção:', e.message);
            }
        }

        await dbRun('DELETE FROM doacoes WHERE id = $1', [id]);
        res.json({ mensagem: 'Item removido com sucesso' });

    } catch (erro) {
        console.error('Erro ao deletar:', erro.message);
        res.status(500).json({ erro: 'Erro ao remover item' });
    }
});

function verificarToken(req, res, next) {
    const token = req.headers['authorization']?.split(' ')[1];

    if (!token) {
        return res.status(401).json({ erro: 'Token de autenticação necessário' });
    }

    try {
        const usuarioDecodificado = jwt.verify(token, process.env.JWT_SECRET || 'segredo-padrao-mudou-no-deploy');
        req.usuario = usuarioDecodificado;
        next();
    } catch (erro) {
        return res.status(403).json({ erro: 'Token inválido ou expirado' });
    }
}

function dbGet(sql, params) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function dbAll(sql, params) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function dbRun(sql, params) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err, result) {
            if (err) reject(err);
            else resolve(result); 
        });
    });
}

module.exports = router;