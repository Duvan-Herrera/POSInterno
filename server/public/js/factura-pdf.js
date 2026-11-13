(() => {
  const rotulo = typeof module === 'object' ? require('./rotulos').rotulo : window.rotulo;
  const ancho = 300, alto = 500;
  const formatoMonto = new Intl.NumberFormat('es-CR', { maximumFractionDigits: 0 });
  const monto = valor => 'CRC ' + formatoMonto.format(Number(valor) || 0).replace(/\s/g, ' ');
  const cp1252 = {'€':128,'‘':145,'’':146,'“':147,'”':148,'–':150,'—':151};
  const literal = valor => Array.from(String(valor ?? '').normalize('NFC'), c => {
    const n = c.codePointAt(0);
    if (n >= 32 && n <= 126) return /[()\\]/.test(c) ? '\\' + c : c;
    if (n >= 160 && n <= 255 || cp1252[c]) return '\\' + (cp1252[c] || n).toString(8).padStart(3,'0');
    return /\s/u.test(c) ? ' ' : '?';
  }).join('');
  function dividir(valor, maximo) {
    const lineas = [];
    let linea = '';
    for (const palabra of String(valor ?? '').trim().split(/\s+/u)) {
      if (linea && linea.length + palabra.length + 1 > maximo) {
        lineas.push(linea);
        linea = '';
      }
      let resto = palabra;
      while (resto.length > maximo) {
        lineas.push(resto.slice(0,maximo));
        resto = resto.slice(maximo);
      }
      linea += (linea ? ' ' : '') + resto;
    }
    if (linea) lineas.push(linea);
    return lineas;
  }
  function crear(f, restaurante, fecha) {
    const paginas = [];
    let contenido, y;
    function hoja() {
      contenido = '1 g 0 0 300 500 re f\n0.8 G 0.7 w 10 10 280 480 re S\n0.08 g\n';
      paginas.push(contenido);
      y = alto - 29;
    }
    function escribir(texto, tam, fuerte) {
      if (y < 31) {
        hoja();
        escribir('Orden #' + f.numero_factura + ' (continuación)', 9, true);
        y -= 4;
      }
      contenido += 'BT /' + (fuerte ? 'F2' : 'F1') + ' ' + tam + ' Tf 21 ' + y + ' Td (' + literal(texto) + ') Tj ET\n';
      paginas[paginas.length-1] = contenido;
      y -= tam + 5;
    }
    function linea(valor, tam=10, fuerte=false) {
      for (const parte of dividir(valor,Math.floor(250/(tam*0.6)))) escribir(parte,tam,fuerte);
    }
    hoja();
    linea('DOCUMENTO INTERNO DE CONTROL',9,true);
    linea('NO VÁLIDO COMO FACTURA ELECTRÓNICA',9,true);
    y -= 6;
    linea(restaurante,15,true);
    linea('Orden de Consumo #' + f.numero_factura,11,true);
    linea('Fecha: ' + fecha);
    linea(f.mesas || 'Sin mesa');
    if (f.estado === 'anulada') linea('ORDEN ANULADA',11,true);
    const personas = [...new Set(f.items.map(i=>i.subcuenta_nombre).filter(Boolean))];
    if (personas.length) linea('Clientes: ' + personas.join(', '));
    y -= 6;
    linea('Consumo',11,true);
    for (const i of f.items) {
      const detalle = [i.cantidad + ' × ' + i.plato_nombre + (i.tamano ? ' (' + i.tamano + ')' : ''),
        personas.length > 1 ? i.subcuenta_nombre : '', monto(i.precio_unitario*i.cantidad)].filter(Boolean);
      linea(detalle.join(' · '));
    }
    y -= 6;
    linea('Total: ' + monto(f.monto_total),13,true);
    linea('Forma de pago',11,true);
    for (const m of f.metodos) linea(rotulo(m.metodo_pago) + ' · ' + monto(m.monto));
    y -= 4;
    linea('Muchas gracias por su visita',10);
    linea('Este documento es solo para verificar su consumo.',9);
    const objetos = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Count ' + paginas.length + ' /Kids [' + paginas.map((_,i)=>(5+i*2)+' 0 R').join(' ') + '] >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>',
    ];
    paginas.forEach((stream,i)=>{
      objetos.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+ancho+' '+alto+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(6+i*2)+' 0 R >>');
      objetos.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
    });
    // Todo el PDF está en ASCII: los desplazamientos coinciden con los bytes.
    let pdf = '%PDF-1.4\n';
    const offsets = [];
    objetos.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';});
    const xref = pdf.length;
    pdf += 'xref\n0 '+(objetos.length+1)+'\n0000000000 65535 f \n';
    for (const off of offsets) pdf += String(off).padStart(10,'0')+' 00000 n \n';
    return pdf+'trailer\n<< /Size '+(objetos.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  }
  if (typeof module === 'object') module.exports = { crear };
  else window.DuvlyFacturaPDF = { crear };
})();
