// ====== main.js ======

// عناصر DOM
const canvas = document.getElementById('threeCanvas');
const imageInput = document.getElementById('imageInput');
const gridWidthInput = document.getElementById('gridWidth');
const gridHeightInput = document.getElementById('gridHeight');
const generateBtn = document.getElementById('generateBtn');
const cubeCountSpan = document.getElementById('cubeCount');

const modeSelect = document.getElementById('mode');
const maxDepthInput = document.getElementById('maxDepth');

const statusSpan = document.getElementById('status');
const infoX = document.getElementById('infoX');
const infoY = document.getElementById('infoY');
const infoZ = document.getElementById('infoZ');
const infoRow = document.getElementById('infoRow');
const infoCol = document.getElementById('infoCol');

const hiddenCanvas = document.getElementById('hiddenCanvas');
const hiddenCtx = hiddenCanvas.getContext('2d');

// مشهد three.js
let scene, camera, renderer, controls, raycaster, mouse;
let voxels = [];  // { mesh, x, y, z, row, col }

initThree();
animate();

function initThree() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    let width = canvas.clientWidth;
    let height = canvas.clientHeight;
    if (width === 0 || height === 0) {
        width = window.innerWidth * 0.6;
        height = window.innerHeight * 0.6;
    }

    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 40, 60);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio || 1);

    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(30, 50, 30);
    scene.add(dirLight);

    const gridHelper = new THREE.GridHelper(80, 40, 0x444444, 0x222222);
    gridHelper.position.y = -0.5;
    scene.add(gridHelper);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    window.addEventListener('resize', onWindowResize);
    renderer.domElement.addEventListener('click', onCanvasClick);
}

function onWindowResize() {
    let width = canvas.clientWidth;
    let height = canvas.clientHeight;
    if (width === 0 || height === 0) {
        width = window.innerWidth * 0.6;
        height = window.innerHeight * 0.6;
    }

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
}

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}

// إزالة المكعبات القديمة
function clearVoxels() {
    voxels.forEach(v => {
        scene.remove(v.mesh);
        v.mesh.geometry.dispose();
        v.mesh.material.dispose();
    });
    voxels = [];
}

// إنشاء مكعب واحد
function createVoxel(x, y, z, color, row, col) {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshLambertMaterial({ color });
    const mesh = new THREE.Mesh(geometry, material);

    mesh.position.set(x, y, z);
    scene.add(mesh);

    voxels.push({ mesh, x, y, z, row, col });
}

// توليد المكعبات من الصورة
function generateVoxelsFromImage(img, gridW, gridH, mode, maxDepth) {
    clearVoxels();

    hiddenCanvas.width = gridW;
    hiddenCanvas.height = gridH;

    hiddenCtx.clearRect(0, 0, gridW, gridH);
    hiddenCtx.drawImage(img, 0, 0, gridW, gridH);

    let imgData;
    try {
        imgData = hiddenCtx.getImageData(0, 0, gridW, gridH);
    } catch (e) {
        alert('حدث خطأ أثناء قراءة بيانات الصورة.');
        console.error(e);
        return;
    }

    const data = imgData.data;
    const offsetX = -gridW / 2;
    const offsetZ = -gridH / 2;

    for (let row = 0; row < gridH; row++) {
        for (let col = 0; col < gridW; col++) {
            const index = (row * gridW + col) * 4;
            const r = data[index];
            const g = data[index + 1];
            const b = data[index + 2];
            const a = data[index + 3];

            if (a < 10) continue;

            const color = new THREE.Color(r / 255, g / 255, b / 255);
            const x = offsetX + col;
            const z = offsetZ + row;

            if (mode === '2d') {
                const y = 0;
                createVoxel(x, y, z, color, row, col);
            } else {
                const brightness = (r + g + b) / (3 * 255);
                let height = Math.round(1 + brightness * (maxDepth - 1));
                if (height < 1) height = 1;

                for (let level = 0; level < height; level++) {
                    const y = level;
                    createVoxel(x, y, z, color, row, col);
                }
            }
        }
    }

    cubeCountSpan.textContent = voxels.length.toString();

    if (voxels.length > 0) {
        statusSpan.textContent = 'جاهز، اضغط على مكعب لأي تفاصيل';

        const size = Math.max(gridW, gridH, maxDepth);
        camera.position.set(0, size * 1.2, size * 1.8);
        controls.target.set(0, 0, 0);
        controls.update();
    } else {
        statusSpan.textContent = 'لم يتم توليد أي مكعبات، تأكد من الصورة والإعدادات.';
    }
}

// زر التوليد
generateBtn.addEventListener('click', () => {
    console.log('زر التوليد شغال ✔');

    const file = imageInput.files && imageInput.files[0];
    if (!file) {
        alert('اختر صورة أولاً');
        return;
    }

    let gridW = parseInt(gridWidthInput.value, 10);
    let gridH = parseInt(gridHeightInput.value, 10);

    if (isNaN(gridW) || isNaN(gridH) || gridW < 1 || gridH < 1) {
        alert('أدخل قيم صحيحة لعرض وارتفاع الشبكة.');
        return;
    }

    const mode = modeSelect.value;
    let maxDepth = parseInt(maxDepthInput.value, 10);
    if (isNaN(maxDepth) || maxDepth < 1) maxDepth = 1;

    const img = new Image();
    img.onload = () => {
        console.log('الصورة Loaded ✔');
        generateVoxelsFromImage(img, gridW, gridH, mode, maxDepth);
    };
    img.onerror = () => {
        alert('حدث خطأ في قراءة الصورة.');
    };

    img.src = URL.createObjectURL(file);
});

// اختيار مكعب بالضغط على الكانفس
function onCanvasClick(event) {
    if (voxels.length === 0) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    mouse.set(x, y);

    raycaster.setFromCamera(mouse, camera);
    const meshes = voxels.map(v => v.mesh);
    const intersects = raycaster.intersectObjects(meshes);

    if (intersects.length > 0) {
        const hit = intersects[0].object;
        const voxel = voxels.find(v => v.mesh === hit);
        if (voxel) {
            highlightVoxel(voxel);
            showVoxelInfo(voxel);
        }
    }
}

// تمييز المكعب المحدد
let lastHighlighted = null;
function highlightVoxel(voxel) {
    if (lastHighlighted && lastHighlighted.mesh) {
        lastHighlighted.mesh.material.emissive = new THREE.Color(0x000000);
    }
    voxel.mesh.material.emissive = new THREE.Color(0xffffff);
    lastHighlighted = voxel;
}

// عرض معلومات المكعب
function showVoxelInfo(voxel) {
    statusSpan.textContent = 'مكعب محدد';
    infoX.textContent = voxel.x.toFixed(2);
    infoY.textContent = voxel.y.toFixed(2);
    infoZ.textContent = voxel.z.toFixed(2);
    infoRow.textContent = voxel.row;
    infoCol.textContent = voxel.col;
}
