const DB_NAME = 'apoema_sian';
const DB_VERSION = 1;
const STORE_NAMES = ['apropriadores','obras','locais','grupos_servico','unidades','servicos','lancamentos','configuracoes'];
let db;
let dirty = false;
let editingId = null;

const today = new Date();
const isoToday = today.toISOString().slice(0,10);

const initialData = {
  apropriadores:[{nome:'Evert',ativo:true,padrao:true},{nome:'Maicon Mestre',ativo:true,padrao:false},{nome:'Outro',ativo:true,padrao:false}],
  obras:[{nome:'Reserva Apoema',ativo:true,padrao:true}],
  locais:['Rua Ecoaba','Rua Guainumbi','Rua Airy','Rua Upaba','Rua Panamã','Rua Paranaguaçu','Av. Apoema Interna','Av. Apoema Externa','Rua Caeté','Rotatória Clube','Beach Club','Portaria','Clube','Outro'].map((nome,ordem)=>({nome,tipo:'frente',ativo:true,ordem:ordem+1})),
  grupos_servico:['Água','Esgoto','Recalque','Elétrica','Eletrônica','Gás','Iluminação pública','Irrigação','Pavimentação','Beach Club','Apoio de máquina','Chegada de material','Estrutura','Drenagem','Outro'].map((nome,ordem)=>({nome,ativo:true,ordem:ordem+1})),
  unidades:['m','m²','m³','un','viagens','lotes','horas','sem quantidade','kg'].map(sigla=>({sigla,descricao:sigla,ativo:true})),
  servicos:[]
};

const serviceSeed = [['Água','Escavação de vala água','m³',1],['Água','Assentamento de tubo de água','m',2],['Água','Reaterro de vala água','m³',3],['Água','Ligação de lote água','un',4],['Água','Caixa/registro de água','un',5],['Beach Club','Infraestrutura','sem quantidade',1],['Estrutura','Armação','kg',1],['Drenagem','Escavação de vala drenagem','m³',1],['Chegada de material','Areia suja','viagens',1]];

const el = id => document.getElementById(id);
const saveStatus = (msg='Salvo.')=>{ el('saveStatus').textContent = msg; el('lastSave').textContent = `Último salvamento: ${new Date().toLocaleString('pt-BR')}`; dirty=false; };
const markDirty = ()=>{ dirty=true; el('saveStatus').textContent='Existem alterações não salvas...'; };
window.addEventListener('beforeunload',e=>{ if(dirty){ e.preventDefault(); e.returnValue=''; }});

function openDb(){
  return new Promise((resolve,reject)=>{
    const req = indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded = ()=>{
      const d = req.result;
      STORE_NAMES.forEach(s=>{ if(!d.objectStoreNames.contains(s)){ d.createObjectStore(s,{keyPath:'id',autoIncrement:true}); }});
    };
    req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
  });
}
const tx = (store,mode='readonly')=>db.transaction(store,mode).objectStore(store);
const getAll = store => new Promise((res,rej)=>{ const r=tx(store).getAll(); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
const add = (store,obj)=> new Promise((res,rej)=>{ const r=tx(store,'readwrite').add(obj); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
const put = (store,obj)=> new Promise((res,rej)=>{ const r=tx(store,'readwrite').put(obj); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
const del = (store,id)=> new Promise((res,rej)=>{ const r=tx(store,'readwrite').delete(id); r.onsuccess=()=>res(); r.onerror=()=>rej(r.error); });

async function seed(){
  if((await getAll('obras')).length) return;
  for(const k of ['apropriadores','obras','locais','grupos_servico','unidades']) for(const it of initialData[k]) await add(k,it);
  const grupos = await getAll('grupos_servico'); const unidades = await getAll('unidades');
  for(const [grupo,nome,u,ordem] of serviceSeed){
    await add('servicos',{grupo_id:grupos.find(g=>g.nome===grupo)?.id,nome,unidade_padrao_id:unidades.find(x=>x.sigla===u)?.id,exige_quantidade:u!=='sem quantidade',ativo:true,ordem});
  }
  await put('configuracoes',{id:1,status_diario:'aberto',data_atual:isoToday});
}

async function initForm(){
  const [obras,ap,locais,grupos,servicos,unidades] = await Promise.all(STORE_NAMES.slice(0,6).map(getAll));
  const form = el('entryForm');
  form.innerHTML = '';
  const fields = [
    ['data','Data','date',isoToday],['obra_id','Obra','select',obras],['apropriador_id','Apropriador','select',ap],['local_id','Local','select',locais],['grupo_id','Grupo','select',grupos],['servico_id','Serviço','select',servicos],['unidade_id','Unidade','select',unidades],['quantidade','Quantidade','number',''],['situacao','Situação','selectSimple',['iniciado','em andamento','concluído','com restrição']],['conferencia','Conferência','selectSimple',['confirmado','estimado','a conferir']],['efetivo','Equipe','text',''],['equipamentos','Equipamentos','text',''],['origem','Origem','selectSimple',['apropriação direta','informação do mestre','medição própria','conferência visual','outro']],['observacao','Observação','text','']
  ];
  for(const [id,label,type,val] of fields){
    const wrap=document.createElement('label'); wrap.textContent=label;
    let input;
    if(type==='select'){ input=document.createElement('select'); input.id=id; val.filter(v=>v.ativo!==false).forEach(v=>{ const o=document.createElement('option'); o.value=v.id; o.textContent=v.nome||v.sigla; input.appendChild(o);}); }
    else if(type==='selectSimple'){ input=document.createElement('select'); input.id=id; val.forEach(v=>{ const o=document.createElement('option'); o.value=v; o.textContent=v; input.appendChild(o);}); }
    else { input=document.createElement('input'); input.id=id; input.type=type; input.value=val; if(id==='quantidade') input.min='0'; }
    input.onchange=()=>markDirty(); wrap.appendChild(input); form.appendChild(wrap);
  }
  const serviço = el('servico_id'); const unidade = el('unidade_id');
  serviço.onchange = ()=>{ markDirty(); const s=servicos.find(x=>x.id==serviço.value); unidade.value=s.unidade_padrao_id; checkUnitDiff(); filterService(); };
  el('grupo_id').onchange=()=>{markDirty();filterService();}; unidade.onchange=()=>{markDirty();checkUnitDiff();};
}

function checkUnitDiff(){ el('unitHint').textContent=''; const s=el('servico_id').value,u=el('unidade_id').value; if(!s) return; getAll('servicos').then(servs=>{ const serv=servs.find(x=>x.id==s); if(serv && String(serv.unidade_padrao_id)!==String(u)){ el('unitHint').textContent='⚠️ Unidade alterada manualmente em relação ao padrão do serviço.'; }}); }
function filterService(){ const g=el('grupo_id').value; const s=el('servico_id'); [...s.options].forEach(o=>{ o.hidden=false; }); getAll('servicos').then(servs=>{ [...s.options].forEach(o=>{ const sv=servs.find(v=>v.id==o.value); if(g && sv && String(sv.grupo_id)!==String(g)) o.hidden=true;}); }); }

async function saveEntry(){
  const data = Object.fromEntries(['data','obra_id','apropriador_id','local_id','grupo_id','servico_id','unidade_id','quantidade','situacao','conferencia','observacao','efetivo','equipamentos','origem'].map(k=>[k,el(k).value]));
  if(!data.local_id || !data.servico_id) return alert('Informe local e serviço.');
  if(data.quantidade && Number(data.quantidade)<0) return alert('Quantidade não pode ser negativa.');
  const serv = (await getAll('servicos')).find(s=>s.id==data.servico_id);
  if(serv?.exige_quantidade && !data.quantidade) return alert('Este serviço exige quantidade.');
  const d = new Date(data.data); data.semana = Math.ceil((((d - new Date(d.getFullYear(),0,1))/86400000)+new Date(d.getFullYear(),0,1).getDay()+1)/7); data.mes=d.getMonth()+1; data.ano=d.getFullYear(); data.status_diario='aberto'; data.criado_em=new Date().toISOString(); data.atualizado_em=data.criado_em;
  if(editingId){ data.id=editingId; data.atualizado_em=new Date().toISOString(); }
  editingId ? await put('lancamentos',data) : await add('lancamentos',data);
  localStorage.setItem('apoema_fallback',JSON.stringify(data));
  editingId=null; await renderEntries(); await renderDashboard(); saveStatus();
}

async function renderEntries(){
  const all=await getAll('lancamentos'); const day=all.filter(e=>e.data===isoToday);
  const [locais,grupos,servicos,unidades] = await Promise.all(['locais','grupos_servico','servicos','unidades'].map(getAll));
  const fl=el('filterLocal').value,fg=el('filterGrupo').value;
  const list=day.filter(e=>(!fl||e.local_id==fl)&&(!fg||e.grupo_id==fg));
  el('entriesList').innerHTML=list.map(e=>`<div class='entry'><b>${locais.find(x=>x.id==e.local_id)?.nome||''}</b> | ${grupos.find(x=>x.id==e.grupo_id)?.nome||''} | ${servicos.find(x=>x.id==e.servico_id)?.nome||''} | ${e.quantidade||'-'} ${unidades.find(x=>x.id==e.unidade_id)?.sigla||''} | ${e.situacao} | ${e.conferencia}<br/><button onclick='editEntry(${e.id})'>Editar</button> <button onclick='duplicateEntry(${e.id})'>Duplicar</button> <button onclick='deleteEntry(${e.id})'>Excluir</button></div>`).join('') || 'Sem lançamentos hoje.';
}

window.editEntry=async(id)=>{ const e=(await getAll('lancamentos')).find(x=>x.id===id); Object.keys(e).forEach(k=>{ if(el(k)) el(k).value=e[k]??''; }); editingId=id; markDirty(); };
window.duplicateEntry=async(id)=>{ const e=(await getAll('lancamentos')).find(x=>x.id===id); delete e.id; e.criado_em=new Date().toISOString(); e.atualizado_em=e.criado_em; await add('lancamentos',e); await renderEntries(); await renderDashboard(); saveStatus(); };
window.deleteEntry=async(id)=>{ if(confirm('Excluir lançamento?')){ await del('lancamentos',id); await renderEntries(); await renderDashboard(); saveStatus(); }};

async function renderDashboard(){ const all=await getAll('lancamentos'); const day=all.filter(e=>e.data===isoToday); const month=all.filter(e=>e.mes===today.getMonth()+1&&e.ano===today.getFullYear()); const by=(arr,key)=>arr.reduce((a,c)=>(a[c[key]]=(a[c[key]]||0)+1,a),{}); el('dashboard').innerHTML=`<h2>Diário do dia (${isoToday})</h2><p>Total de lançamentos: <b>${day.length}</b></p><p>Itens "a conferir": <b>${day.filter(x=>x.conferencia==='a conferir').length}</b> • Com restrição: <b>${day.filter(x=>x.situacao==='com restrição').length}</b></p><p>Produção por grupo no dia: ${JSON.stringify(by(day,'grupo_id'))}</p><p>Produção por grupo no mês: ${JSON.stringify(by(month,'grupo_id'))}</p>`; }

function csv(rows){return rows.map(r=>r.map(v=>`"${String(v??'').replaceAll('"','""')}"`).join(';')).join('\n');}
async function exportCsv(mode){ const all=await getAll('lancamentos'); let rows=all; let name=''; if(mode==='day'){rows=all.filter(r=>r.data===isoToday);name=`apropriacao_apoema_${isoToday}.csv`;} else { const m=String(today.getMonth()+1).padStart(2,'0'); rows=all.filter(r=>r.mes===today.getMonth()+1&&r.ano===today.getFullYear()); name=`apropriacao_apoema_${today.getFullYear()}-${m}.csv`; }
  const ref = {}; for(const s of ['obras','apropriadores','locais','grupos_servico','servicos','unidades']) ref[s]=await getAll(s);
  const head=['Data','Semana','Mês','Ano','Obra','Apropriador','Local','Grupo','Serviço','Quantidade','Unidade','Situação','Conferência','Efetivo','Equipamentos','Observação','Origem','Criado em','Atualizado em'];
  const body=rows.map(r=>[r.data,r.semana,r.mes,r.ano,ref.obras.find(x=>x.id==r.obra_id)?.nome,ref.apropriadores.find(x=>x.id==r.apropriador_id)?.nome,ref.locais.find(x=>x.id==r.local_id)?.nome,ref.grupos_servico.find(x=>x.id==r.grupo_id)?.nome,ref.servicos.find(x=>x.id==r.servico_id)?.nome,r.quantidade,ref.unidades.find(x=>x.id==r.unidade_id)?.sigla,r.situacao,r.conferencia,r.efetivo,r.equipamentos,r.observacao,r.origem,r.criado_em,r.atualizado_em]);
  const blob=new Blob([csv([head,...body])],{type:'text/csv;charset=utf-8;'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; a.click();
}

async function backup(){ const data={}; for(const s of STORE_NAMES) data[s]=await getAll(s); const blob=new Blob([JSON.stringify(data)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`copia_seguranca_${isoToday}.json`; a.click(); }
async function restore(file){ const data=JSON.parse(await file.text()); for(const s of STORE_NAMES){ const os=tx(s,'readwrite'); (await getAll(s)).forEach(r=>os.delete(r.id)); for(const item of (data[s]||[])) os.put(item);} setTimeout(()=>location.reload(),500); }

function setupActions(){
  el('saveEntry').onclick=saveEntry; el('resetForm').onclick=()=>location.reload();
  el('filterLocal').onchange=renderEntries; el('filterGrupo').onchange=renderEntries;
  el('exportDay').onclick=()=>exportCsv('day'); el('exportMonth').onclick=()=>exportCsv('month');
  el('backup').onclick=backup; el('restore').onclick=()=>el('restoreFile').click(); el('restoreFile').onchange=(e)=>restore(e.target.files[0]);
  el('txtReport').onclick=async()=>{ const day=(await getAll('lancamentos')).filter(x=>x.data===isoToday); alert('Relatório de produtividade\nObra: Reserva Apoema\nData: '+isoToday+'\nApropriador: '+(el('apropriador_id').selectedOptions[0]?.text||'')+'\n\nTotal de lançamentos: '+day.length); };
  el('closeDiary').onclick=async()=>{ await put('configuracoes',{id:1,status_diario:'fechado',data_atual:isoToday}); alert('Diário fechado.'); saveStatus(); };
  el('openRegistry').onclick=()=>alert('Cadastros podem ser atualizados diretamente no aparelho por versão futura avançada.');
}

(async function(){ if('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js'); db=await openDb(); await seed(); await initForm();
  const locais=await getAll('locais'), grupos=await getAll('grupos_servico'); locais.forEach(l=>el('filterLocal').append(new Option(l.nome,l.id))); grupos.forEach(g=>el('filterGrupo').append(new Option(g.nome,g.id)));
  setupActions(); await renderEntries(); await renderDashboard(); saveStatus();})();
