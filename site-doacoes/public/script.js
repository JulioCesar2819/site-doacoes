const API_URL = window.location.origin + '/api';
let token = localStorage.getItem('token');

document.addEventListener('DOMContentLoaded', () => {
    if (token) {
        atualizarInterfaceLogado();
    }
    
    carregarDoacoes();
    
    document.getElementById('loginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('loginEmail').value;
        const senha = document.getElementById('loginSenha').value;
        
        try {
            const resposta = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, senha })
            });
            
            const dados = await resposta.json();
            
            if (!resposta.ok) {
                alert(dados.erro || 'Erro no login');
                return;
            }
            
            token = dados.token;
            localStorage.setItem('token', token);
            fecharModal();
            atualizarInterfaceLogado();
            carregarDoacoes();
            
        } catch (erro) {
            console.error('Erro no login:', erro);
            alert('Erro ao conectar com o servidor');
        }
    });
    
    document.getElementById('cadastroForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const nome = document.getElementById('cadastroNome').value;
        const email = document.getElementById('cadastroEmail').value;
        const senha = document.getElementById('cadastroSenha').value;
        
        try {
            const resposta = await fetch(`${API_URL}/auth/cadastro`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nome, email, senha })
            });
            
            const dados = await resposta.json();
            
            if (!resposta.ok) {
                alert(dados.erro || 'Erro no cadastro');
                return;
            }
            
            token = dados.token;
            localStorage.setItem('token', token);
            fecharModal();
            atualizarInterfaceLogado();
            
        } catch (erro) {
            console.error('Erro no cadastro:', erro);
            alert('Erro ao conectar com o servidor');
        }
    });
    
    document.getElementById('FormsDoacao').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const descricao = document.getElementById('descricao').value;
        const imagemInput = document.getElementById('imagem');
        
        const formData = new FormData();
        formData.append('descricao', descricao);
        
        if (imagemInput.files[0]) {
            formData.append('imagem', imagemInput.files[0]);
        }
        
        try {
            const resposta = await fetch(`${API_URL}/doacoes`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` },
                body: formData
            });
            
            if (!resposta.ok) {
                const erro = await resposta.json();
                alert('Erro ao postar: ' + (erro.erro || 'Erro desconhecido'));
                return;
            }
            
            alert('Doação publicada com sucesso!');
            document.getElementById('FormsDoacao').reset();
            carregarDoacoes();
            
        } catch (erro) {
            console.error('Erro:', erro);
            alert('Erro ao conectar com o servidor');
        }
    });
});

function atualizarInterfaceLogado() {
    document.getElementById('btnLogin').style.display = 'none';
    document.getElementById('btnCadastro').style.display = 'none';
    document.getElementById('userInfo').style.display = 'flex';
    document.getElementById('formulario').style.display = 'block';
    
    fetch(`${API_URL}/auth/perfil`, {
        headers: { 'Authorization': `Bearer ${token}` }
    })
    .then(res => res.json())
    .then(dados => {
        document.getElementById('nomeUsuario').textContent = dados.nome || '';
    })
    .catch(erro => {
        console.error('Erro ao pegar perfil:', erro);
    });
}

function logout() {
    token = null;
    localStorage.removeItem('token');
    document.getElementById('btnLogin').style.display = 'inline-block';
    document.getElementById('btnCadastro').style.display = 'inline-block';
    document.getElementById('userInfo').style.display = 'none';
    document.getElementById('formulario').style.display = 'none';
    alert('Você saiu da conta.');
}

function mostrarModal(tipo) {
    document.getElementById('modalAuth').style.display = 'block';
    document.getElementById('formLogin').style.display = tipo === 'login' ? 'block' : 'none';
    document.getElementById('formCadastro').style.display = tipo === 'cadastro' ? 'block' : 'none';
}

function fecharModal() {
    document.getElementById('modalAuth').style.display = 'none';
}

window.onclick = function(event) {
    const modal = document.getElementById('modalAuth');
    if (event.target === modal) {
        fecharModal();
    }
}

async function carregarDoacoes() {
    try {
        const resposta = await fetch(`${API_URL}/doacoes`);
        
        if (!resposta.ok) {
            const erro = await resposta.json();
            console.error('Erro ao carregar doações:', erro.erro);
            exibirDoacoes([]);
            return;
        }
        
        const doacoes = await resposta.json();
        
        console.log('Doações carregadas:', doacoes);
        
        if (!Array.isArray(doacoes)) {
            console.error('Resposta inesperada:', doacoes);
            exibirDoacoes([]);
            return;
        }
        
        exibirDoacoes(doacoes);
    } catch (erro) {
        console.error('Erro ao carregar doações:', erro);
        exibirDoacoes([]);
    }
}

function exibirDoacoes(doacoes) {
    if (!Array.isArray(doacoes)) {
        doacoes = [];
    }
    
    const lista = document.getElementById('listaDoacoes');
    lista.innerHTML = '';
    
    if (doacoes.length === 0) {
        lista.innerHTML = '<p style="text-align: center; color: #686868;">Nenhuma doação postada ainda.</p>';
        return;
    }
    
    doacoes.forEach(doacao => {
        const card = document.createElement('div');
        card.className = 'doacao-card';
        
        console.log('Doacao:', doacao);
        console.log('imagemPath:', doacao.imagemPath);
        
        let imagemHtml = '';
        if (doacao.imagemPath && doacao.imagemPath !== 'null' && doacao.imagemPath !== null) {
            imagemHtml = `<img src="${doacao.imagemPath}" alt="Imagem do item" style="max-width: 200px; max-height: 200px; object-fit: cover; border-radius: 4px;">`;
        } else {
            imagemHtml = `<div style="width: 200px; height: 200px; background: #ddd; border-radius: 4px; display: flex; align-items: center; justify-content: center; color: #666;">Sem imagem</div>`;
        }
        
        let dataFormatada = doacao.data || 'Data não disponível';
        
        card.innerHTML = `
            ${imagemHtml}
            <div class="doacao-info">
                <h3>${doacao.postador}</h3>
                <p>${doacao.descricao}</p>
                <small>Postado em: ${dataFormatada}</small>
            </div>
        `;
        
        lista.appendChild(card);
    });
}