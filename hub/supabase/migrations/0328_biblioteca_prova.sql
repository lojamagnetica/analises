-- Etapa F (Montador de conteúdo): etiqueta "prova" = cliente real, depoimento e bastidor.
-- Os modelos de cliente real e bastidor que estavam em desejo/novidade passam para prova (Atrair = novidade e desejo;
-- Conectar = prova; Vender = vender). Os já marcados como prova (depoimentos) continuam.
set lock_timeout='8s';
update modelos_design set objetivo='prova'
where objetivo in ('desejo','novidade') and (
  (colecao='61 Posts de Moda Feminina' and nome='pack-feminino-pagina21')
  or (colecao='Coleção Infantil' and nome='Apresentação da loja · palavra ao fundo')
  or (colecao='Trend Edit' and nome in ('Momentos do mês · palavra sublinhada','Desabafo · frase no meio'))
  or (colecao='Fim de ano' and nome='Obrigada, ano · 4 fotos')
  or (colecao='Coleção Classy' and nome='Selfie no espelho · faixas de destaque')
);
