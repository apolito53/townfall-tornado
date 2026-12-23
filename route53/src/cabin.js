// Pickup body and cab, in chassis metres. The glass sits in the openings
// between these rails, including in outside views.
function buildCabin(m){
  const paint=0xe58222,orange=0xf19b40,ochre=0x99501c,steel=0x97a7aa,alloy=0x62747e;
  const seal=0x101519,carbon=0x19212a,vinyl=0x29323a,leather=0x343e48,cloth=0x475561;
  const felt=0x3a444e,ivory=0xece4c9,teal=0x64fbdc,red=0xc63521;
  const sides=[-1,1],zero=[0,0,0];
  function box(x,y,z,w,h,d,c,r=0,rot=zero,glow=0){
    m.box([x,y,z],[w,h,d],c,rot,r,glow);
  }
  const bar=(a,b,r,c,n=8)=>m.rod(a,b,r,c,r,n);
  const pipe=(points,r,c)=>m.tube(points,r,c,7);

  // The outer sheet, compressed rubber bead and trim follow the same
  // rake as the ends of the glass. Keep the driver's A pillar narrow.
  const lean=Math.atan2(.07,.925);
  function pillar(s,z0,z1,width){
    const dy=Math.hypot(.925,.07),rise=z1-z0;
    const length=Math.hypot(dy,rise)+.043;
    m.group([s*1.02,1.8925,(z0+z1)*.5],[Math.atan2(rise,dy),0,s*lean],()=>{
      box(0,0,0,.061,length,width+.019,seal,.009);
      box(s*.022,0,0,.042,length,width,paint,.01);
      box(-s*.025,0,0,.053,length,width+.007,vinyl,.013);
      box(-s*.046,0,0,.023,length,width-.015,cloth,.009);
      box(-s*.058,0,-width*.29,.003,length-.045,.003,alloy);
    });
  }

  // Hard points and reflection planes for the towing mirrors.
  function mirror(width,height,depth,side){
    const w=width*.5-.012,h=height*.5-.011,z=depth*.5+.003;
    box(0,0,0,width,height,depth,carbon,.016);
    box(0,.003,-depth*.36,width-.008,height-.011,depth*.56,side?paint:vinyl,.01);
    box(0,0,z-.006,2*w+.009,2*h+.01,.01,alloy,.004);
    m.quad([-w,-h,z],[w,-h,z],[w,h,z],[-w,h,z],0xb3c9d3,-2);
    if(side){
      box(0,-height*.23,z+.0008,2*w,.0035,.002,vinyl);
      box(side*(w+.009),0,-.013,.015,.021,.051,0xffb446,.005,zero,.56);
    }else{
      for(let j=-1;j<=1;j++)box(j*.016,-h-.01,.012,.012,.009,.012,seal,.002);
      box(w-.018,-h-.005,z,.007,.003,.003,teal,.001,zero,.95);
    }
  }
  box(0,2.263,-.982,.075,.125,.041,seal,.013,[.465,0,0]);
  pipe([[0,2.249,-.977],[0,2.236,-.921],[0,2.19,-.878],[0,2.19,-.84]],.014,carbon);
  m.group([0,2.19,-.835],[.17,-.243,0],()=>mirror(.299,.088,.044,0));

  // Raised window sill, stitched pad, latch, window rockers and map bin.
  function door(s){
    const panel=(x,y,z,...args)=>box(s*x,y,z,...args);
    panel(1.064,.939,-.1375,.098,.722,2.535,paint);
    panel(1.042,1.342,-.1375,.092,.179,2.535,paint,.009);
    panel(1.086,1.34,-.1375,.042,.162,2.535,paint,.009,[0,0,s*.305]);
    panel(1.028,1.437,-.135,.1,.035,2.506,seal,.009);
    panel(.979,1.419,-.135,.09,.063,2.497,leather,.014);
    // Panel gaps on the exterior.
    for(const z of [-1.149,.372,1.02])panel(1.114,.951,z,.003,.677,.009,ochre);
    for(const z of [.122,.839]){
      panel(1.115,1.327,z,.027,.056,.205,ochre,.011);
      panel(1.132,1.34,z,.041,.034,.159,carbon,.011);
      panel(1.149,1.349,z,.01,.014,.147,alloy,.004);
    }
    panel(.986,.994,-.136,.105,.826,2.476,vinyl,.023);
    panel(.937,1.331,-.22,.089,.125,1.19,carbon,.024);
    panel(.916,1.321,-.11,.058,.069,.866,leather,.015);
    panel(.888,1.318,-.106,.005,.004,.831,ochre);
    for(let j=0;j<34;j++)panel(.885,1.32,-.502+j*.024,.002,.003,.014,orange);
    panel(.92,1.31,-.645,.057,.092,.211,seal,.014);
    panel(.889,1.321,-.654,.022,.024,.152,steel,.009,[0,-s*.099,0]);
    panel(.884,1.352,-.574,.012,.011,.027,red,.003);
    panel(.927,1.062,-.233,.071,.391,1.075,cloth,.033);
    panel(.877,1.156,-.243,.173,.078,.889,carbon,.029);
    panel(.867,1.187,-.078,.164,.044,.494,leather,.018);
    panel(.868,1.197,-.495,.111,.013,.257,seal,.005);
    for(const i of sides)for(const j of sides){
      panel(.863+.022*i,1.209,-.5+.04*j,.038,.019,.066,vinyl,.006,[-.06,0,0]);
      panel(.863+.022*i,1.219,-.5+.04*j,.02,.003,.005,teal,0,zero,.54);
    }
    pipe([[s*.901,1.279,-.583],[s*.852,1.26,-.539],[s*.822,1.2,-.34]],.017,alloy);
    panel(.897,.807,-.156,.11,.137,.845,carbon,.02);
    panel(.899,.877,-.156,.083,.016,.784,seal,.006);
    panel(.909,.891,-.634,.069,.263,.223,carbon,.023);
    for(let i=-6;i<=6;i++)panel(.874,.89+.015*i,-.634,.005,.006,.174,seal);
    panel(.926,1.06,.676,.04,.582,.488,carbon,.018);
    panel(.916,1.205,.688,.057,.077,.44,cloth,.017);
    panel(.957,1.465,.225,.012,.049,.014,steel,.004);
    panel(.956,1.489,.225,.019,.017,.028,seal,.005);

    const x=s*1.262;
    panel(1.069,1.495,-.863,.097,.18,.176,carbon,.025);
    pipe([[s*1.075,1.51,-.874],[s*1.187,1.54,-.853],[x,1.63,-.855]],.031,vinyl);
    m.group([x,1.663,-.853],[-.068,s<0?.376:-.54,0],()=>mirror(.258,.19,.088,s));
  }

  // Open sky between the four roof rails. The leading crossmember holds
  // the visors and map lamps. The trailing one carries the dome light.
  function roof(){
    for(const s of sides){
      box(s*.895,2.38,.01,.216,.08,1.924,paint,.012);
      box(s*.895,2.34,.008,.208,.035,1.903,felt,.009);
      box(s*.786,2.365,.025,.032,.078,1.224,seal,.007);
      box(s*.817,2.323,.025,.023,.015,1.19,alloy,.006);
      box(s*.822,2.317,.025,.011,.005,1.19,seal);
      box(s*.976,2.323,.017,.069,.064,1.84,leather,.017);
      const x=s*.931;
      for(const z of [-.4,-.134]){
        box(x,2.308,z,.071,.043,.049,vinyl,.012);
        box(x,2.286,z,.045,.009,.029,seal,.004);
      }
      pipe([[x,2.302,-.4],[s*.89,2.244,-.391],[s*.885,2.24,-.373],
        [s*.885,2.24,-.165],[s*.89,2.244,-.143],[x,2.302,-.134]],.017,carbon);
      bar([s*.885,2.24,-.354],[s*.885,2.24,-.18],.019,leather);
      for(const z of [.396,.467,.538])box(s*.885,2.319,z,.077,.013,.012,carbon,.005);
    }
    for(const [z,depth,edge] of [[-.756,.372,-.57],[.79,.34,.62]]){
      box(0,2.38,z,1.623,.08,depth,paint,.008);
      box(0,2.339,z,1.616,.036,depth,felt,.01);
      box(0,2.362,edge,1.587,.085,.032,seal,.007);
    }
    box(0,2.324,-.931,1.948,.044,.053,carbon,.012);
    for(const s of sides){
      const x=s*.529;
      m.group([x,2.302,-.785],[-.039,0,0],()=>{
        box(0,0,0,.641,.032,.209,leather,.014);
        box(.061*s,-.016,0,.36,.014,.148,vinyl,.005);
        // Sun visor vanity cover and a worn warning label.
        box(.054*s,-.025,.052,.097,.006,.009,alloy,.002);
        box(-.211*s,-.018,-.023,.123,.005,.112,ivory,.002);
        box(-.211*s,-.021,.018,.113,.002,.022,orange);
        for(let j=0;j<6;j++)box(-.211*s,-.021,-.057+j*.01,.103,.002,.004,carbon);
        for(const i of sides)box(.271*i,-.005,-.092,.036,.053,.039,cloth,.01);
      });
    }
    box(0,2.312,-.746,.302,.068,.302,vinyl,.021);
    box(0,2.275,-.746,.271,.019,.256,carbon,.008);
    for(const s of sides){
      box(.096*s,2.265,-.738,.053,.01,.169,ivory,.004,zero,.35);
      for(let j=-2;j<=2;j++)box(.096*s,2.259,-.738+.029*j,.046,.003,.005,0xbeb296);
      box(.032*s,2.261,-.722,.041,.024,.066,leather,.007);
      box(.032*s,2.247,-.72,.017,.004,.005,orange,0,zero,.8);
    }
    box(0,2.319,.8,.262,.038,.122,vinyl,.013);
    box(0,2.296,.8,.197,.018,.087,ivory,.007,zero,.35);
  }

  function seat(s){
    const x=.42*s;
    // Seat runners, shell, padded seat cushion and contrasting side bolsters.
    for(const i of sides){
      box(x+i*.191,.643,-.018,.045,.082,.768,alloy,.008);
      box(x+i*.191,.71,-.018,.062,.097,.546,carbon,.009);
    }
    box(x,.865,-.041,.512,.267,.466,carbon,.043);
    box(x,.978,-.085,.572,.146,.581,leather,.042);
    box(x,1.041,-.087,.372,.052,.552,cloth,.021);
    for(let j=0;j<5;j++)box(x,1.069,-.267+j*.085,.348,.006,.011,leather);
    for(const i of sides){
      box(x+.227*i,1.046,-.072,.12,.127,.534,vinyl,.041);
      box(x+.168*i,1.08,-.095,.008,.008,.44,ochre,.003);
    }
    m.group([x,1.318,.297],[.132,0,0],()=>{
      box(0,0,0,.525,.596,.132,carbon,.053);
      box(0,.006,-.057,.427,.565,.107,leather,.048);
      box(0,.014,-.088,.369,.487,.066,cloth,.025);
      for(let j=0;j<6;j++)box(0,.135-j*.061,-.121,.337,.007,.006,leather,.002);
      for(const i of sides){
        box(.231*i,-.018,-.051,.106,.49,.156,vinyl,.046,[0,i*.15,-i*.125]);
        pipe([[i*.211,-.203,-.127],[i*.184,.081,-.134],
          [i*.163,.191,-.123],[i*.121,.239,-.105]],.003,orange);
        bar([i*.079,.259,0],[i*.079,.397,0],.012,steel);
      }
      box(0,.226,-.102,.135,.037,.01,carbon,.004);
      for(const i of sides)box(.016*i,.225,-.109,.039,.009,.004,orange,0,[0,0,-i*.446]);
    });
    const top=s<0?1.763:1.949,base=s<0?1.617:1.672;
    box(x,(top+base)/2,.353,.332,top-base,.162,vinyl,.042);
    box(x,(top+base)/2,.294,.282,top-base-.04,.057,leather,.026);
    box(x,top-.041,.263,.235,.004,.004,ochre);
    // Shoulder anchor above the side window line and webbing stowed
    // against the pillar. Belt release is accessible beside the console.
    box(s*.952,1.825,.374,.059,.096,.079,carbon,.017);
    box(s*.913,1.827,.374,.024,.03,.099,alloy,.009);
    box(s*.892,1.447,.365,.015,.741,.052,seal,.005,[.028,0,-s*.061]);
    box(s*.885,1.357,.37,.038,.073,.071,vinyl,.007);
    box(s*.87,1.309,.37,.012,.067,.038,steel,.004);
    box(s*.143,1.039,.068,.045,.155,.066,carbon,.009,[-.24,0,0]);
    box(s*.143,1.113,.049,.029,.017,.044,red,.005,[-.24,0,0]);
  }

  function consoleAndGear(){
    box(0,.843,-.363,.24,.513,.98,carbon,.025);
    box(0,1.094,-.364,.237,.042,.936,vinyl,.015);
    box(0,1.15,-.038,.246,.115,.397,leather,.036);
    for(const i of sides)box(i*.083,1.208,-.039,.004,.004,.294,ochre);
    box(0,1.149,-.235,.108,.034,.025,seal,.009);
    // Gear selector and two recessed drink holders. Only one is in use.
    box(0,1.12,-.678,.176,.014,.215,alloy,.006);
    box(0,1.129,-.674,.157,.014,.193,seal,.006);
    box(-.024,1.14,-.674,.029,.016,.154,vinyl,.008);
    for(let i=0;i<4;i++)box(.034,1.138,-.737+i*.042,.018,.006,.009,i===3?teal:steel,.002,zero,.72);
    bar([-.024,1.139,-.658],[-.024,1.255,-.605],.015,alloy);
    box(-.024,1.26,-.605,.06,.069,.086,leather,.022,[-.27,0,0]);
    box(-.024,1.29,-.615,.04,.016,.055,alloy,.006,[-.27,0,0]);
    for(const z of [-.49,-.338]){
      bar([0,1.106,z],[0,1.123,z],.063,alloy,16);
      bar([0,1.122,z],[0,1.126,z],.055,seal,16);
    }
    const can=(a,b,r,color)=>bar([0,a,-.338],[0,b,-.338],r,color,16);
    can(1.118,1.296,.041,0x9b4920);can(1.165,1.241,.042,ochre);
    can(1.272,1.291,.042,steel);can(1.291,1.313,.045,carbon);
    can(1.31,1.318,.042,vinyl);
    box(0,1.32,-.33,.024,.008,.046,seal,.003);

    // A paper survey grid under a spring clip on the passenger seat.
    m.group([.423,1.081,-.103],[0,-.139,0],()=>{
      box(0,0,0,.267,.021,.364,0x83664a,.008);
      box(0,.012,0,.247,.008,.341,0xe2d4b5,.003);
      for(let i=-3;i<=3;i++){
        box(.028*i,.017,0,.001,.001,.28,0x9ea9a1);
        box(0,.017,.036*i,.206,.001,.001,0x9ea9a1);
      }
      for(const [x,z,l,a] of [[.03,.01,.24,-.316],[-.043,-.009,.202,1.15],[.023,-.072,.147,.916]]){
        box(x,.018,z,.004,.001,l,0xb4522e,0,[0,a,0]);
      }
      box(0,.022,-.146,.108,.015,.045,alloy,.005);
      box(0,.03,-.162,.088,.01,.012,carbon,.003);
      bar([-.06,.023,-.084],[-.081,.023,.087],.005,0x143651);
    });
  }

  // The low cargo deck leaves a clear view of the probe rack through
  // the split rear window. A strapped instrument case sits on the deck.
  function cargo(){
    box(0,.989,1.089,2.163,.889,.079,paint);
    box(0,1.023,1.043,2.069,.769,.095,vinyl,.015);
    box(0,1.413,1.065,2.065,.082,.132,leather,.021);
    box(0,1.455,1.101,2.037,.021,.067,seal,.006);
    for(const i of sides){
      box(i*.376,1.894,1.045,.033,.941,.038,seal,.005,[-.182,0,0]);
      box(i*.376,1.894,1.025,.014,.944,.017,alloy,.003,[-.182,0,0]);
    }
    box(.362,1.61,1.07,.063,.118,.055,carbon,.01,[-.182,0,0]);
    box(0,2.321,.943,1.97,.067,.067,carbon,.015);
    box(0,2.362,.983,.42,.06,.035,0xcf351c,.012);
    box(0,.853,.718,1.86,.529,.535,carbon,.033);
    box(0,1.13,.734,1.89,.053,.57,leather,.019);
    box(.212,1.267,.71,.92,.202,.387,ochre,.029);
    box(.212,1.358,.71,.938,.02,.4,seal,.008);
    box(.212,1.396,.71,.931,.062,.395,paint,.018);
    for(const s of sides){
      const x=.21+s*.294;
      box(x,1.35,.503,.082,.099,.03,carbon,.01);
      box(x,1.327,.487,.057,.051,.012,steel,.005);
      box(x+.088*s,1.263,.706,.059,.343,.438,seal,.012);
      box(x+.088*s,1.268,.481,.044,.074,.015,alloy,.004);
    }
    for(let j=0;j<7;j++)box(-.049+j*.085,1.428,.708,.051,.014,.327,ochre,.007);
    box(.21,1.293,.488,.223,.035,.061,carbon,.013);
  }

  box(0,.558,-.132,2.216,.07,2.536,seal);
  box(0,.942,-1.36,2.15,.809,.094,carbon);
  for(const s of sides){
    pillar(s,-1.405,-.94,.077);
    pillar(s,.38,.38,.107);
    pillar(s,1.13,.96,.167);
    door(s);
    seat(s);
    box(s*.453,.607,-.625,.709,.022,.903,vinyl,.008);
    for(let j=-4;j<=4;j++)box(s*.453+.068*j,.623,-.635,.016,.009,.791,carbon,.003);
  }
  roof();
  cargo();
  consoleAndGear();
}
