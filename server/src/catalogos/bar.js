// Precios de venta en CRC. La tercera columna de cervecería es la única usada.
const tragos = {
  Tequilas: [['1800 Claro',2500],['1800 Reposado',2500],['1800 Añejo',2500],['1800 Coco',2500],['José Cuervo Oscuro',1500],['José Cuervo Claro',1500],['Jarana Oscuro',1500],['Jarana Claro',1500],['Don Julio Añejo',4500],['Don Julio Claro',3000]],
  Vodkas: [['Absolut',2000],['Vodka Smirnoff',1500],['Hpnotiq',2000]],
  Ron: [['Colorado',1000],['Abuelo',1500],['Centenario',1500],['Capitán Morgan',1500],['Flor de Caña Coco',1500],['Flor de Caña Claro',1500],['Flor de Caña 4',1500],['Flor de Caña 7',2000],['Flor de Caña 10',2500],['Flor de Caña 12',3000],['Flor de Caña 18',4000],['Bacardí Claro',1500],['Bacardí Oscuro',1500],['Zacapa 23',4500]],
  Whisky: [['Chivas 18',4500],['Chivas 12',2500],["Buchanan’s 18",5000],["Buchanan’s 12",3000],['Old Parr 18',4500],['Old Parr 12',2500],['Jack Negro',2000],['Jack Miel',2000],['Jack Manzana',2000],['Jack Canela',2000],['Glenfiddich 12',3500],['Glenfiddich Reserve',7000],['Johnnie Rojo',1500],['Johnnie Negro',2500],['Johnnie Doble',3000],['Johnnie Blonde',2000],['Something',1500],['Black & White',1500],['J&B',1500],['Jameson',2000],['Jameson Triple',2500],['Jameson Negro',3000],['Dewar’s',1500]],
  Antioqueños: [['Aguardiente Azul',1500],['Aguardiente Rojo',1500],['Aguardiente Verde',1500]],
  'Otros licores': [['Malibú',2000],['Tequila Rose',2000],['Baileys',2000],['Jägermeister',2000],['Pitufo',2000],['Campari',1500],['Valdespino',1500],['Cacique',1000],['Anís',1000]],
};
const unidades = {
  Cervezas: [['Cerveza Imperial',1500],['Cerveza Bavaria',2000],['Heineken',2000],['Heineken Cero',2000],['Sol',1800],['Rock',1500]],
  'Bebidas preparadas': [['Adán y Eva',2000],['Smirnoff (bebida)',2000],['Cuba',2000]],
  Refrescos: [['Tropical Vidrio',1200],['Tropical Desechable',1500]],
  Vinos: [['Navarro Correas',18000],['Luigi Bosca',18000],['Marqués de Cáceres',18000],['Contenda',10000],['Frontera Frutal',9000]],
};
// El renglón «Glenfiddich» sin precio no se publica.
module.exports = { tragos, unidades };
