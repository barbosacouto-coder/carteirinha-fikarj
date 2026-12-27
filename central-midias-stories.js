const labels={sem_cartoes:'Sem aniversariantes',publicado:'Publicação confirmada',parcial:'Parcial',falhou:'Falha',consulta_portal:'Consulta ao Portal',permissao_meta:'Permissão da Meta',execucao:'Execução não confirmada'};
export function iniciarStoriesCentral(sb) {
  const root=document.getElementById('centralStories');
  if(!root || root.dataset.iniciado) return;
  root.dataset.iniciado='1';
  const status=root.querySelector('[role=status]'), list=root.querySelector('tbody');
  const toggle=root.querySelector('[data-stories-toggle]'), cfg=root.querySelector('[data-stories-config]');
  let enabled=null;
  async function config(){
    toggle.disabled=true;
    const {data,error}=await sb.from('central_midias_stories_config').select('habilitado').eq('id',1).maybeSingle();
    if(error || !data){cfg.textContent='Autorização indisponível; nenhuma mudança foi feita.';return;}
    enabled=data.habilitado===true;
    cfg.textContent=enabled?'Autorização diária ativa na Central. Publicação depende da liberação técnica e da Meta.':'Autorização diária pausada na Central.';
    toggle.textContent=enabled?'Pausar Stories diários':'Autorizar Stories diários';
    toggle.disabled=false;
  }
  toggle.addEventListener('click',async()=>{
    if(enabled===null)return;
    const next=!enabled;
    if(!confirm(next?'Autorizar a rotina diária de aniversário nos Stories das contas oficiais?':'Pausar as próximas execuções diárias dos Stories?'))return;
    toggle.disabled=true;
    try{
      const {data,error}=await sb.from('central_midias_stories_config').update({habilitado:next}).eq('id',1).select('habilitado').single();
      if(error || data?.habilitado!==next)throw Error();
      await config();
    }catch{cfg.textContent='Não foi possível confirmar a alteração. Atualize antes de tentar novamente.';}
  });
  async function refresh(){
    status.textContent='Consultando o histórico...';
    list.replaceChildren();
    const {data,error}=await sb.from('central_midias_stories_execucoes')
      .select('data,execucao,tentativa,previstos,instagram,facebook,estado,erro')
      .order('data',{ascending:false}).order('registrado_em',{ascending:false}).limit(45);
    if(error){ status.textContent='Histórico indisponível. Nenhuma publicação está sendo inferida.'; return; }
    if(!data.length){status.textContent='Nenhuma execução integrada registrada. Isso não confirma publicação.';return;}
    for(const row of data){
      const tr=document.createElement('tr');
      for(const v of [row.data.split('-').reverse().join('/'),row.previstos??'Não apurado',row.instagram,row.facebook,labels[row.estado]||'Desconhecido',labels[row.erro]||'—']){
        const td=document.createElement('td');td.className='px-2 py-2 border-b border-slate-700';td.textContent=String(v);tr.append(td);
      }
      const td=document.createElement('td');td.className='px-2 py-2 border-b border-slate-700';
      if(/^\d{1,20}$/.test(row.execucao)){
        const a=document.createElement('a');a.className='text-sky-300 underline';a.href='https://github.com/barbosacouto-coder/fikarj-cartoes-diarios/actions/runs/'+row.execucao;
        a.target='_blank';a.rel='noopener noreferrer';a.textContent='Ver execução';td.append(a)}
      tr.append(td);list.append(tr);
    }
    status.textContent='Histórico atualizado; número publicado por rede confirmado pelo registro de entrega.';
  }
  root.querySelector('[data-stories-refresh]').addEventListener('click',()=>{
    refresh().catch(()=>{status.textContent='Não foi possível consultar o histórico.'});
    config().catch(()=>{cfg.textContent='Autorização indisponível.'});
  });
  config().catch(()=>{cfg.textContent='Autorização indisponível.'});
  refresh().catch(()=>{status.textContent='Não foi possível consultar o histórico.'});
}
