// Forecast waypoints in seconds, metres east, metres south and EF class.
// A named point on the extended route is also an intercept on a public road.
const ChaseTrack = (() => {
  const quick=[[0,86,483,2.8],[10,47,410,2.52],[25,-40,324,3.2],
               [37,-169,230,3.6],[48,-220,96,3.12],[58,-164,-29,2.53],
               [70,-40,-172,3.54],[81,90,-256,4.06],[90,224,-318,2.09]];
  const crossings=[{x:-40,z:324,t:25,name:'Maple Grove'},
    {x:-220,z:96,t:48,name:'West junction'},{x:-40,z:-172,t:70,name:'Downtown'},
    {x:86,z:-253,t:81,name:'North road'}];
  const period=620;
  const county=[
    // East grain elevators, then south along the edge of the county.
    [98,345,-350,2.86],[108,370,-520,3.17,'North fields'],
    [118,511,-603,3.77],[132,700,-494,3.46,'East junction'],
    [145,810,-306,2.53],[159,700,-71,3.1,'East road'],
    [171,625,146,4.23],[187,584,409,3.84,'East highway'],
    // Curl back through the neighbourhoods and over the water tower.
    [201,368,515,3.4],[214,140,409,3.95,'Maple east'],
    [224,113,254,2.64],[234,92,96,2.98,'Water tower'],
    [249,-40,-86,4.19,'Downtown'],[265,-220,-253,4.52,'Town edge'],
    [277,-380,-392,3.23],[287,-412,-520,2.86,'West fields'],
    // West Ridge and the outer farms.
    [300,-535,-728,3.72],[312,-700,-811,4.32,'West Ridge'],
    [322,-887,-799,3.2],[330,-950,-706,3.0],
    [341,-874,-520,3.36,'West farm'],[359,-700,-322,2.55,'West road'],
    [372,-612,-144,3.65],[385,-700,93,4.15,'West pasture'],
    [398,-838,244,3.47],[409,-813,409,3.05,'West highway'],
    [425,-700,525,3.8,'West farms'],[439,-526,535,3.12],
    // Sweep past the co-op and across the downtown grid from the west.
    [453,-336,409,2.8,'West highway'],[466,-369,217,3.95],
    [475,-317,69,4.25],[483,-220,8,3.31,'Grain Co.'],
    [490,-136,-66,2.65],[502,40,-86,3.22,'Downtown'],
    [516,140,96,3.62,'Tower park'],[530,302,229,2.77],
    // Cross East Fields and the southern farms on the way back to Red Barn.
    [545,514,409,3.43,'East highway'],[556,560,582,4.35],
    [573,576,772,3.64,'East Fields'],[588,327,896,2.67],
    [600,168,772,3.37,'South farms'],[615,105.5,519.5,2.94]
  ];
  // The last five seconds approach on the opening tangent. Include both
  // opening waypoints so the closing segment matches velocity and EF rate.
  const full=[...quick,...county,...quick.slice(0,2).map(([t,x,z,ef])=>[t+period,x,z,ef])];
  const stops=[...crossings];
  for(const [t,x,z,,name] of county)if(name)stops.push({x,z,t,name});
  // Red Barn is en route to Maple Grove. Offer it on return laps only,
  // keeping the same first intercept in every mode.
  const [entry,x,z]=quick[1];
  stops.push({x,z,t:period+entry,name:'Red Barn'});

  function crossing(time,extended=false){
    if(!extended)return crossings.find(p=>p.t>time-1);
    // Return absolute times even while looking across the lap boundary.
    const start=Math.max(0,Math.floor((time-1-entry)/period))*period;
    const next=stops.find(p=>p.t>time-start-1);
    return start?{...next,t:start+next.t}:next;
  }
  const mix=(x,y,t)=>x+(y-x)*t;
  function forecast(time,extended=false){
    const track=extended?full:quick;
    if(extended)time%=period;
    let i=0;
    while(i<track.length-2 && time>track[i+1][0])i++;
    const a=track[Math.max(i-1,0)],b=track[i],c=track[i+1],d=track[Math.min(i+2,track.length-1)];
    const span=c[0]-b[0],u=Math.max(0,Math.min(1,(time-b[0])/span)),v=1-u;
    // Cubic Hermite segments with shared derivatives at each waypoint.
    const coord=k=>mix(b[k],c[k],u*u*(3-2*u))+span*u*v*(
      v*(c[k]-a[k])/(c[0]-a[0])-u*(d[k]-b[k])/(d[0]-b[0]));
    return {x:coord(1),z:coord(2),ef:coord(3)};
  }
  return {forecast,crossing};
})();
