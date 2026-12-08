import {identity, transform, determinant, multiply, translation, scaling, rotation, axisRotation, radians} from "./math.js";
import {flange, measurements} from "./geometry.js";
import {bounds, drawOrtho, drawPerspective} from "./render.js";

const $ = id => document.getElementById(id);
const values = {
  t: "Вектор переноса", s: "Коэффициенты", a: "Точка P₁", b: "Точка P₂", l: "Источник света"
};
for (const node of document.querySelectorAll("[data-vector]")) {
  const [id, defaults, prefix] = node.dataset.vector.split(":");
  const fieldset = document.createElement("fieldset");
  fieldset.innerHTML = "<legend>" + values[id] + "</legend><div></div>";
  const row = fieldset.lastElementChild;
  for (const [i,value] of defaults.split(",").entries()) {
    const axis = "xyz"[i];
    row.insertAdjacentHTML("beforeend", '<label class="field"><span>'+prefix+axis+'</span><input type="number" step="any" required id="'+id+i+'" value="'+value+'"></label>');
  }
  node.append(fieldset);
}

const object = {mesh:flange(6,8), model:identity(), mode:"solid"};
const cameraDefaults = {yaw:0.53,pitch:0.36,zoom:1};
const cameraState = {...cameraDefaults};
let pending = false;
const read = id => $(id).valueAsNumber;
const vector = id => [0,1,2].map(i => read(id+i));
const valid = values => values.every(value => Number.isFinite(value) && Math.abs(value) <= 1e8);
const decimals = (value, n=3) => {
  if (Math.abs(value) < 1e-12) return "0";
  if (Math.abs(value) >= 1e5 || Math.abs(value) < 10**(-n)) return value.toExponential(2);
  return String(Number(value.toFixed(n)));
};
const numberList = (values, n) => values.map(value => decimals(value,n)).join(", ");
const worldVertices = object => object.mesh.vertices.map(v => transform(object.model,v).slice(0,3));
let cameraFrame = bounds(worldVertices(object));

function render() {
  pending = false;
  const world = worldVertices(object), box = bounds(world);
  const {mesh,model} = object, fallbackP1 = [20,0,-15], fallbackP2 = [20,70,95];
  const p1 = vector("a"), p2 = vector("b"), light = vector("l");
  const stats = drawPerspective($("camera"),world,mesh,cameraFrame,{
    ...cameraState, mode:object.mode, textured:$("texture").checked, showAxis:$("showAxis").checked,
    p1:valid(p1) ? p1 : fallbackP1, p2:valid(p2) ? p2 : fallbackP2,
    light:valid(light) ? light : [150,220,260], cull:$("cull").checked, mirrored:determinant(model)<0
  });
  for (const [id,axes] of [["xy",[0,1]],["xz",[0,2]],["yz",[1,2]]]) {
    drawOrtho($(id),axes,world,mesh,box,object.mode==="triangles");
  }
  $("matrix").innerHTML = model.map(row => "<tr>"+row.map(v => "<td>"+decimals(v,4)+"</td>").join("")+"</tr>").join("");
  const {mean,area} = measurements(mesh,world);
  const expected = 0;
  const topologyOK = mesh.chi===expected && mesh.closed && mesh.connected;
  const entries = [
    ["Вершины V",mesh.vertices.length], ["Рёбра E",mesh.edges.length], ["Треугольники F",mesh.triangles.length],
    ["V − E + F",mesh.chi+" · "+(topologyOK ? "проверка пройдена" : "ошибка сетки")],
    ["Сеточный центр","("+numberList(mean)+")"], ["Площадь поверхности",decimals(area,2)+" ед.²"]
  ];
  if (object.mode==="solid") entries.push(["На растеризацию / отсечено",stats.drawn+" / "+stats.culled]);
  $("diagnostics").innerHTML = entries.map(([label,value]) => "<dt>"+label+"</dt><dd>"+value+"</dd>").join("");
  const {N,M,Rin,hole,H,twist,taper} = mesh.parameters;
  $("meshInfo").textContent = N+" зубьев · "+M+" углов отверстия · H "+decimals(H,1)+
    " · закрутка "+decimals(twist,1)+"° · сужение "+decimals(taper,3)+
    " · Rвн "+decimals(Rin,1)+" · rотв "+decimals(hole,1)+" · отверстие по оси Z";
}
function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(render);
}
function reportError(error) {
  $("message").textContent = error ? error.message : "";
}
function onSubmit(id, action) {
  $(id).addEventListener("submit",event => {
    event.preventDefault();
    try {
      action();
      reportError(null);
      schedule();
    } catch (error) {
      reportError(error);
    }
  });
}
function apply(operation) {
  const candidate = multiply(operation,object.model);
  const points = object.mesh.vertices.map(v => transform(candidate,v).slice(0,3));
  if (!points.every(valid) || Math.abs(determinant(candidate)) < 1e-10) {
    throw new Error("Предел численной устойчивости. Уменьшите преобразование или сбросьте матрицу.");
  }
  object.model = candidate;
}
function checkedVector(id) {
  const result = vector(id);
  if (!valid(result)) throw new Error("Введите три конечных числа модулем до 10⁸.");
  return result;
}
onSubmit("translate",() => apply(translation(checkedVector("t"))));
onSubmit("scale",() => {
  const factors = checkedVector("s");
  if (factors.some(v => Math.abs(v) < 1e-6)) throw new Error("Для объёмной сетки модуль каждого масштаба должен быть не меньше 10⁻⁶.");
  apply(scaling(factors));
});
onSubmit("rotate",() => {
  const axis = [0,0,0];
  axis[Number($("coordAxis").value)] = 1;
  apply(rotation(axis,radians(read("coordAngle")%360)));
});
onSubmit("arbitrary",() => apply(axisRotation(checkedVector("a"),checkedVector("b"),radians(read("axisAngle")%360))));
onSubmit("seedForm",() => {
  const seed = read("seed");
  if (!Number.isInteger(seed) || seed < -2147483648 || seed > 2147483647) {
    throw new Error("Seed должен быть знаковым 32-битным целым числом.");
  }
  const mesh = flange(seed, Number($("detail").value));
  object.mesh = mesh;
  object.model = identity();
  cameraFrame = bounds(worldVertices(object));
});

$("mode").addEventListener("change",() => {
  object.mode=$("mode").value;
  if (object.mode !== "solid") $("texture").checked=false;
  schedule();
});
$("texture").addEventListener("change",() => {
  if ($("texture").checked) {
    object.mode="solid";
    $("mode").value="solid";
  }
  schedule();
});
$("reset").addEventListener("click",() => {object.model=identity(); cameraFrame=bounds(worldVertices(object)); reportError(null); schedule();});
$("cameraReset").addEventListener("click",() => {cameraFrame=bounds(worldVertices(object)); Object.assign(cameraState,cameraDefaults); schedule();});
for (const id of ["showAxis","cull","a0","a1","a2","b0","b1","b2","l0","l1","l2"]) $(id).addEventListener("input",schedule);
const camera = $("camera");
let pointer = null;
const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
function orbit(dx,dy) {
  cameraState.yaw -= dx;
  cameraState.pitch = clamp(cameraState.pitch+dy,-1.47,1.47);
  schedule();
}
function zoom(factor) {
  cameraState.zoom = clamp(cameraState.zoom*factor,0.31,4);
  schedule();
}
camera.addEventListener("pointerdown",event => {
  if (event.button !== 0 || !event.isPrimary) return;
  pointer = {id:event.pointerId,x:event.clientX,y:event.clientY};
  camera.setPointerCapture(event.pointerId);
});
camera.addEventListener("pointermove",event => {
  if (event.pointerId !== pointer?.id) return;
  orbit((event.clientX-pointer.x)*0.008,(event.clientY-pointer.y)*0.008);
  pointer.x=event.clientX;
  pointer.y=event.clientY;
});
camera.addEventListener("lostpointercapture",() => {pointer=null;});
camera.addEventListener("wheel",event => {
  event.preventDefault();
  const amount = event.deltaY*(event.deltaMode===1 ? 16 : event.deltaMode===2 ? 200 : 1);
  zoom(Math.exp(amount*0.001));
},{passive:false});
camera.addEventListener("keydown",event => {
  const actions = {
    ArrowLeft:()=>orbit(-0.08,0), ArrowRight:()=>orbit(0.08,0),
    ArrowUp:()=>orbit(0,-0.08), ArrowDown:()=>orbit(0,0.08),
    "+":()=>zoom(0.90), "=":()=>zoom(0.90), "-":()=>zoom(1.11)
  };
  if (actions[event.key]) {event.preventDefault(); actions[event.key]();}
});
new ResizeObserver(schedule).observe(camera);
schedule();
