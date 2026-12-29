const tickets = [
  [1,29,32,33,35,2,7], [2,11,12,32,34,4,8],
  [1,2,9,16,30,2,5], [4,5,28,34,35,6,9]
];
function level(f,b) {
  if(f===5) return 3-b;
  if(f===4) return 5-b;
  if(f===3) return 7-b;
  if(f===2 && b>0) return 8-b;
  return b===2 ? 7 : 0;
}
function compare(nums,chosen=tickets,prizes={}) {
  return chosen.map(ticket=>{
    const hits=ticket.map((n,i)=> (i<5?nums.slice(0,5):nums.slice(5)).includes(n));
    const f=hits.slice(0,5).filter(Boolean).length, b=hits.slice(5).filter(Boolean).length;
    const rank=level(f,b); return {ticket,hits,f,b,level:rank,amount:prizes[rank]};
  });
}
if(typeof module!=='undefined') module.exports={tickets,level,compare};
