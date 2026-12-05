'use strict';
/* items.js — 아이템 구조 (객체지향). 실제 아이템 목록은 각 기능 모듈이 App.items.define으로 등록
 *
 *  Item      공통: id · kind · name · icon · desc · price · rarity
 *            canBuy(gold) · async acquire() — 얻었을 때 처리 (종류별로 덮어씀). 성공하면 true, 취소하면 false
 *  NodeItem  노드(소환 보드 칸) 아이템 — 얻는 즉시 사용: 마우스로 노드 하나를 고르면 apply(r, c) 실행
 *            def: { target:'노드를 고르세요 문구', filter(cell, r, c) → 고를 수 있나, apply(r, c) }
 *  RelicItem 유물 — 얻으면 App.relics.add(relic) (relics.js가 정의·효과). 이미 가진 유물은 못 삼
 *  def에 acquire(async 함수)를 직접 넣으면 그대로 씀 (node-cards.js의 여러 노드 고르기 카드)
 *  (나중에) ActiveItem 1회용 — 같은 방식으로 Item을 상속해 추가
 *
 *  App.items = { Item, NodeItem, define(def) → 아이템, get(id), all(), byKind(kind) }
 *  보냄: item:acquired {item, target}
 *  필요: 노드 아이템은 App.nodeTarget(node-target.js) */
(()=>{
  const REG=new Map();
  class Item {
    constructor(def){ Object.assign(this, {kind:'item', rarity:'common', price:0, icon:'?', desc:''}, def); }
    canBuy(gold){ return gold>=this.price; }
    async acquire(){ App.emit('item:acquired', {item:this}); return true; }
  }
  class NodeItem extends Item {
    constructor(def){ super({kind:'node', ...def}); }
    // 얻는 즉시 사용: 노드를 고르게 하고 → apply. 고르기를 취소하면 false (상점은 환불)
    async acquire(){
      if(!App.nodeTarget) return false;
      const pick=await App.nodeTarget.pick({prompt:(App.pxIcons || (h=>h))(this.target || `${this.icon} ${this.name} — 바꿀 노드를 클릭하세요`), filter:this.filter ? (cl,r,c)=>this.filter(cl,r,c) : null, color:this.color});
      if(!pick) return false;
      this.apply(pick.r, pick.c);
      App.emit('item:acquired', {item:this, target:pick});
      return true;
    }
  }
  // 유물: 얻으면 App.relics(relics.js)에 등록 — 판이 끝날 때까지 상시 효과
  class RelicItem extends Item {
    constructor(def){ super({kind:'relic', ...def}); }
    canBuy(gold){ return gold>=this.price && !(App.relics && App.relics.has(this.relic)); }
    async acquire(){ if(!App.relics) return false; App.relics.add(this.relic); App.emit('item:acquired', {item:this}); return true; }
  }
  const CLASS={ node:NodeItem, relic:RelicItem };
  function define(def){ const it=new (CLASS[def.kind]||Item)(def); REG.set(it.id, it); return it; }
  App.items={ Item, NodeItem, RelicItem, define, get:id=>REG.get(id), all:()=>[...REG.values()], byKind:k=>[...REG.values()].filter(i=>i.kind===k) };
})();
