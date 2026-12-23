// Shared by the in-cab view and views looking in through the side windows.
const TABLET={at:[.084,1.562,-.722],rot:[-.19,-.51,0],width:.35,height:.197};
function buildDash(m){
  const {box,rod,group}=m;
  const vinyl=0x282e35,trim=0x495059,black=0x101319,chrome=0x939d9e,amber=0xffac3b;
  box([0,1.236,-1.146],[2.04,.52,.564],vinyl,[0,0,0],.054);
  box([0,1.463,-1.144],[2.04,.113,.559],0x232930,[0,0,0],.042);
  box([0,1.397,-.869],[2.02,.021,.027],chrome,[],.006);
  box([0,1.446,-.86],[1.96,.004,.005],0x967153);
  for(let k=-4;k<=4;k++)box([k*.201,1.515,-1.286],[.189,.011,.058],black,[],.005);
  // Recessed cluster with a raised glare hood, padded lip and alloy rings.
  group([-.42,1.519,-.869],[-.13,0,0],()=>{
    box([0,0,-.068],[.51,.207,.149],black,[],.029);
    box([0,0,.006],[.354,.148,.023],trim,[],.01);
    box([0,0,.017],[.344,.137,.007],black);
    group([0,0,.021],[],()=>m.panel(.336,.126,-3,.001,.749));
    box([0,.099,-.074],[.51,.032,.235],vinyl,[.07,0,0],.012);
    for(const i of [-1,1])box([i*.239,.041,-.049],[.025,.113,.169],vinyl,[0,0,i*.095],.009);
  });
  rod([-.42,1.306,-.915],[-.42,1.5,-.62],.071,black,.052,16);
  for(const i of [-1,1]){
    const a=[-.42+i*.168,1.438,-.718];
    rod([-.42,1.431,-.75],a,.009,black);
    rod(a,[a[0]+i*.063,1.443,-.712],.018,trim,.022);
    rod([a[0]+i*.04,1.441,-.714],[a[0]+i*.044,1.442,-.714],.022,chrome);
  }
  function vent(x){
    group([x,1.375,-.851],[],()=>{
      box([0,0,0],[.139,.192,.048],trim,[],.014);
      box([0,0,.016],[.125,.18,.041],black,[],.01);
      for(let i=-4;i<=4;i++)box([0,i*.017,.04],[.117,.008,.021],vinyl,[-.27,0,0],.002);
      box([0,0,.051],[.044,.011,.015],chrome,[],.004);
    });
  }
  for(const x of [-.838,.284,.869])vent(x);
  box([.573,1.183,-.861],[.464,.293,.054],black,[],.021);
  box([.573,1.183,-.849],[.454,.28,.045],vinyl,[],.018);
  box([.573,1.256,-.819],[.126,.032,.017],black,[],.008);
  box([.573,1.263,-.81],[.111,.008,.01],trim);
  // Field radio, rotary knobs, illuminated preset keys and climate dials.
  group([.018,1.285,-.836],[-.16,0,0],()=>{
    box([0,-.09,-.038],[.385,.435,.113],0x414850,[],.018);
    box([0,0,.022],[.365,.165,.042],black,[],.011);
    box([0,.017,.043],[.252,.045,.009],trim);
    group([0,.017,.048],[],()=>m.panel(.242,.031,-3,.751,.999));
    for(let j=0;j<7;j++){
      box([-.104+j*.0347,-.035,.044],[.029,.024,.017],vinyl,[],.004);
      box([-.104+j*.0347,-.035,.053],[.012,.003,.001],j===1?amber:chrome,[],0,.68);
    }
    function dial(x,y,r,accent){
      rod([x,y,.029],[x,y,.057],r,chrome,r,24);
      rod([x,y,.056],[x,y,.083],r*.9,vinyl,r*.84,24);
      rod([x,y,.082],[x,y,.085],r*.66,black,r*.68,24);
      box([x,y+r*.68,.085],[.003,r*.52,.003],accent,[],0,.88);
    }
    for(const i of [-1,1])dial(i*.153,.01,.023,amber);
    for(let i=-1;i<2;i++)dial(i*.104,-.143,.038,i===1?0xff8566:0x89e5f0);
    box([0,-.237,.029],[.289,.055,.043],black,[],.012);
  });
  // Rubber pedals, steel pedal arms and a transmission tunnel.
  for(const [x,w] of [[-.455,.102],[-.304,.066]]){
    rod([x,1.05,-1.09],[x,.736,-.938],.01,trim);
    box([x,.737,-.93],[w,.117,.021],black,[-.42,0,0],.009);
    for(let j=-2;j<=2;j++)box([x,.742+j*.018,-.918-j*.008],[w*.84,.006,.008],trim,[-.42,0,0]);
  }
  box([0,.78,-.788],[.379,.39,.452],black,[],.045);
  // The tablet is bolted to the dash. The same live scan also feeds the
  // accessible touchscreen radar button, which stays within thumb reach.
  rod([.079,1.454,-.946],[.1,1.552,-.745],.03,black);
  group(TABLET.at,TABLET.rot,()=>{
    box([0,0,-.019],[.4,.249,.052],0x10151b,[],.018);
    box([0,0,.004],[.38,.226,.016],trim,[],.007);
    box([0,0,.012],[.374,.22,.012],0x071218,[],.005);
    group([0,0,.0185],[],()=>m.panel(TABLET.width,TABLET.height,-4));
    for(const s of [-1,1])for(const t of [-1,1])
      rod([s*.187,t*.109,0],[s*.187,t*.109,.015],.004,chrome);
    for(let j=0;j<8;j++)box([-.142+j*.041,-.114,.012],[.035,.004,.002],
      [0x59d3c9,0x46bf72,0x9ec943,0xf5cd43,0xf28b41,0xe93829,0xaf2785,0xeb80ad][j],[],0,.8);
    box([.153,.115,.009],[.017,.004,.003],0x62ffce,[],0,1.2);
  });
}
function buildWiper(m){
  const black=0x161b21;
  m.rod([0,0,0],[0,0,.02],.019,black);
  m.box([.25,.009,0],[.513,.014,.013],0x30353c,[0,0,.03],.004);
  for(const i of [-1,1])m.rod([.503,.016,0],[.535+i*.184,0,.013],.005,black,.004,6);
  m.box([.55,0,.015],[.644,.011,.019],black,[],.003);
  m.box([.55,0,.026],[.65,.005,.005],0x080a0e);
}
