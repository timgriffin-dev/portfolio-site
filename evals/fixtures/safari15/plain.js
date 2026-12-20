class A { constructor() { this.x = [1, 2].map((n) => n ?? 0); } }
let a; a ||= new A();
export default a;
