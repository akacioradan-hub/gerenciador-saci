const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const elementos=new Map(), avisos=[], confirmacoes=[], chamadas=[], atualizacoes=[];
function el(id){
  if(!elementos.has(id)){
    const classes=new Set();
    elementos.set(id,{id,value:'',innerHTML:'',textContent:'',dataset:{},required:false,open:false,
      classList:{add(x){classes.add(x)},remove(x){classes.delete(x)},toggle(x,y){if(y)classes.add(x);else classes.delete(x)},contains(x){return classes.has(x)}},
      focus(){}, scrollIntoView(){}, reset(){},setAttribute(){}, addEventListener(){}, showModal(){this.open=true},close(){this.open=false}});
  }
  return elementos.get(id);
}
const buttons=['funcionarios','veiculos','fornecedores','terceirizados'].map(t=>({dataset:{despCatalog:t},setAttribute(){}}));
const fields=['funcionarios','veiculos','fornecedores','terceirizados'].map(t=>({dataset:{despField:t},classList:{toggle(){}}}));
const doc={getElementById(id){return id==='despesas'?null:el(id)},querySelectorAll(sel){return sel==='[data-desp-catalog]'?buttons:sel==='[data-desp-field]'?fields:[]}};
const registros=[
  {id:101,data_pagamento:'2026-11-03',competencia:'2026-11',valor:120,pago:true,tipo:'Vinculado ao salário',salario_id:10,salario_descricao:'Salário de novembro',salario_saldo:880,salario_pago:false,pode_cancelar:true},
  {id:102,data_pagamento:'2026-10-03',competencia:'2026-10',valor:90,pago:true,tipo:'Vinculado ao salário',salario_id:9,salario_descricao:'Salário de outubro',salario_saldo:910,salario_pago:true,pode_cancelar:false},
  {id:103,data_pagamento:'2026-09-03',competencia:'2026-09',valor:40,pago:true,tipo:'Lançamento avulso',salario_id:null,salario_descricao:null,salario_saldo:null,salario_pago:null,pode_cancelar:true},
];
const ctx={document:doc,console,
  dataBR(x){return x||'—'},moeda(x){return `R$ ${Number(x).toFixed(2)}`},
  escaparFinanceiro(x){return String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')},
  msg(m,t){avisos.push([m,t])},confirm(text){confirmacoes.push(text);return true},
  async api(url,options){chamadas.push([url,options?.method||'GET']);
    if(url==='/api/despesas/cadastros/funcionarios/42/adiantamentos')return {registros:[...registros],total:registros.filter(r=>r.pago).reduce((n,r)=>n+r.valor,0)};
    if(options?.method==='DELETE'){const i=registros.findIndex(r=>r.id===Number(url.split('/').pop()));if(i<0)throw Error('Não encontrado');registros.splice(i,1);return {ok:true}}
    throw Error('URL não esperada: '+url);
  },async carregarDespesasDashboard(){atualizacoes.push('dashboard')}
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','static','despesas.js'),'utf8'),ctx);
ctx.carregarDespesas=async()=>{atualizacoes.push('despesas')};
async function run(){
  vm.runInContext('despCadastros.funcionarios=[{id:42,nome:"Joana & Silva"}];trocarCadastroDespesa("funcionarios")',ctx);
  assert.ok(el('despCadBody').innerHTML.includes('abrirAdiantamentosFuncionario(42)'));
  assert.ok(el('despCadBody').innerHTML.includes('Adiantamentos'));
  await vm.runInContext('abrirAdiantamentosFuncionario(42)',ctx);
  assert.equal(el('despAdiantamentosModal').open,true);
  assert.ok(el('despAdiNome').textContent.includes('Joana & Silva'));
  assert.ok(el('despAdiBody').innerHTML.includes('Cancelar adiantamento'));
  assert.ok(el('despAdiBody').innerHTML.includes('Reabra o salário quitado'));
  assert.ok(el('despAdiResumo').textContent.includes('R$ 250.00'));
  await vm.runInContext('cancelarAdiantamentoFuncionario(102)',ctx);
  assert.equal(chamadas.filter(c=>c[1]==='DELETE').length,0,'Não cancelar adiantamento de salário quitado');
  await vm.runInContext('cancelarAdiantamentoFuncionario(101)',ctx);
  assert.ok(confirmacoes.at(-1).includes('retornará ao saldo do salário'));
  assert.ok(chamadas.some(c=>c[0]==='/api/despesas/101'&&c[1]==='DELETE'));
  assert.ok(!el('despAdiBody').innerHTML.includes('cancelarAdiantamentoFuncionario(101)'));
  assert.deepEqual(atualizacoes,['despesas','dashboard']);
  await vm.runInContext('cancelarAdiantamentoFuncionario(103)',ctx);
  assert.ok(confirmacoes.at(-1).includes('sem alterar o saldo'));
  assert.ok(chamadas.some(c=>c[0]==='/api/despesas/103'&&c[1]==='DELETE'));
  assert.ok(el('despAdiResumo').textContent.includes('R$ 90.00'));
  vm.runInContext('fecharAdiantamentosFuncionario()',ctx);
  assert.equal(el('despAdiantamentosModal').open,false);
  assert.ok(avisos.some(a=>a[0].includes('Valor devolvido')));
  const html=fs.readFileSync(path.join(__dirname,'..','templates','index.html'),'utf8');
  for(const id of ['despAdiantamentosModal','despAdiNome','despAdiResumo','despAdiBody','despAdiFechar','despAdiAtualizar'])assert.ok(html.includes(`id="${id}"`));
  const py=fs.readFileSync(path.join(__dirname,'..','despesas.py'),'utf8');
  assert.ok(py.includes("@app.get('/api/despesas/cadastros/funcionarios/<int:funcionario_id>/adiantamentos')"));
  assert.ok(py.includes('pai.valor_base = valor_base(pai) + r.valor'));
  assert.ok(py.includes('pai.valor += r.valor'));
  console.log('OK: botão por funcionário, consulta de todos os meses, cancelamento de salário aberto, bloqueio de salário quitado, lançamento avulso e atualização de totais.');
}
run().catch(e=>{console.error(e);process.exit(1)});
