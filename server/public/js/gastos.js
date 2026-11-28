(function(){
const $=id=>document.getElementById(id), fmt=n=>'₡'+new Intl.NumberFormat('es-CR',{maximumFractionDigits:0}).format(Number(n)||0);
const fechaLocal=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Costa_Rica',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let rol='';
function celda(tr,texto){const td=document.createElement('td');td.textContent=texto;tr.append(td);return td;}
function mensaje(texto){$('mensaje').textContent=texto;}
async function cargar(){
 if (!$('desde').value||!$('hasta').value)return;
 $('filtrar').disabled=true;mensaje('Consultando…');
 try{
  const q=new URLSearchParams({desde:$('desde').value,hasta:$('hasta').value});const data=await apiGet('/gastos?'+q);
  $('ventas').textContent=fmt(data.ventas.total);$('total').textContent=fmt(data.total);$('efectivo').textContent=fmt(data.efectivo);$('neto').textContent=fmt(data.ventas.total-data.total);$('caja').textContent=fmt(data.ventas.efectivo-data.efectivo);
  const tbody=$('filas');tbody.replaceChildren();
  for(const g of data.movimientos){
   const tr=document.createElement('tr');if(g.anulado)tr.className='anulado';
   celda(tr,new Date(g.registrado_en).toLocaleString('es-CR',{timeZone:'America/Costa_Rica'})+' · '+g.registrado_por_nombre);
   celda(tr,g.proveedor+' — '+g.concepto+(g.referencia?' · Ref: '+g.referencia:''));celda(tr,fmt(g.monto_colones));celda(tr,g.metodo_pago);
   const td=celda(tr,g.anulado?'Anulado: '+(g.motivo_anulacion||''):'Vigente');
   if(!g.anulado&&rol==='administrador'){
    const btn=document.createElement('button');btn.type='button';btn.className='gastos-btn gastos-btn-sec';btn.style.marginTop='6px';btn.textContent='Anular';
    btn.addEventListener('click',async()=>{
     const motivo=prompt('Motivo de anulación (mínimo 6 caracteres):');if(motivo===null)return;
     if(motivo.trim().length<6){alert('Escribí un motivo de al menos 6 caracteres');return;}
     if(!confirm('¿Anular este pago? Quedará en el historial y dejará de sumar gastos.'))return;
     btn.disabled=true;try{await apiPost('/gastos/'+g.id+'/anular',{motivo:motivo.trim()});await cargar();}catch(e){alert(e.message);btn.disabled=false;}
    });td.append(document.createElement('br'),btn);
   }
   tbody.append(tr);
  }
  mensaje(data.movimientos.length?'Mostrando '+data.movimientos.length+' movimientos (máximo '+data.limite+').':'No hay pagos en este rango.');
 }catch(e){mensaje('No se pudo consultar: '+e.message);}finally{$('filtrar').disabled=false;}
}
$('form-gasto').addEventListener('submit',async(ev)=>{
 ev.preventDefault();const btn=$('guardar');
 const monto=Number($('monto').value);
 if(!Number.isSafeInteger(monto)||monto<=0){alert('Ingresá un monto válido en colones enteros');return;}
 const cuerpo={proveedor:$('proveedor').value.trim(),concepto:$('concepto').value.trim(),monto,metodo_pago:$('metodo').value,referencia:$('referencia').value.trim()};
 if(!confirm('¿Registrar el pago de '+fmt(monto)+' a '+cuerpo.proveedor+'?'))return;
 btn.disabled=true;try{await apiPost('/gastos',cuerpo);$('form-gasto').reset();mensaje('Gasto registrado correctamente.');await cargar();}
 catch(e){alert('No se registró el pago: '+e.message);}finally{btn.disabled=false;}
});
$('filtrar').addEventListener('click',cargar);
(async()=>{
 const hoy=fechaLocal();$('hasta').value=hoy;$('desde').value=hoy.slice(0,8)+'01';
 try{const res=await fetch('/api/auth/me',{cache:'no-store'});if(!res.ok){location.replace('/login.html');return;}
  const usuario=await res.json();rol=usuario.rol;
  if(!['administrador','dueno'].includes(rol)){location.replace('/');return;}
  if(rol==='dueno')$('zona-crear').hidden=true;
  await cargar();
 }catch(e){mensaje('No se pudo verificar la sesión: '+e.message);}
})();
})();
