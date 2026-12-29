# Gaybe
## Desenvolvimento e validação

Use Node.js 24. Da raiz do projeto:

```sh
npm ci
npx playwright install chromium
npm test
```

Em Linux, use `npx playwright install --with-deps chromium` se faltarem dependências do navegador. Os testes abrem o Gaybe no Chromium com telas e toque simulados de iPhone SE e Pixel 7. Eles usam uma sessão e um banco em memória, sem contato com o Supabase real.

O workflow **Validação do Gaybe** roda em PRs para `main`, em atualizações da `main` e por disparo manual. Não publica nem faz merge. Para impedir merges com falha, configure a proteção da `main` com a checagem **Testes mobile** obrigatória depois que ela aparecer na primeira execução. O GitHub Pages continua publicando a branch `main` após o merge.

O [guia de mudanças](AGENTS.md) descreve como ir do pedido até a conferência da publicação.
