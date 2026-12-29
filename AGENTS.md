# Como evoluir o Gaybe

1. Leia a solicitação e o estado atual da `main`. Defina o resultado observável e o que fica fora desta mudança. Se a solicitação for ampla, entregue primeiro a menor mudança utilizável que resolve um problema comprovado.
2. Trabalhe em uma branch separada. Para uma falha, reproduza-a com dados fictícios e inclua um teste que demonstre a regressão. Preserve o visual, o português do Brasil e os fluxos não relacionados.
3. Implemente e rode `npm test`. Revise o diff e valide o cenário em tela pequena. Nunca use dados financeiros reais em fixtures ou logs. Testes com banco real exigem um ambiente separado, sem afetar a produção.
4. Abra um PR com o problema, a mudança, o resultado dos testes e os limites da validação. Não altere produção nem faça merge automaticamente. Aguarde o teste mobile ficar verde e a revisão do responsável antes do merge.
5. Após um merge aprovado, confira se o GitHub Pages publicou a revisão esperada. Se algo falhar, registre e corrija ou proponha a reversão. Encerre explicando o que entrou, o que foi testado e o que ficou pendente.
