const BLOCK_MAP = [
    { name: 'grass', color: [121, 180, 78] },
    { name: 'dirt', color: [134, 96, 67] },
    { name: 'stone', color: [112, 112, 112] },
    { name: 'wood', color: [157, 128, 79] },
    { name: 'sand', color: [218, 212, 155] },
];

class App {
    constructor() {
        // عناصر DOM
        this.canvas = document.getElementById('threeCanvas');
        this.imageInput = document.getElementById('imageInput');
        this.gridWidthInput = document.getElementById('gridWidth');
        this.gridHeightInput = document.getElementById('gridHeight');
        this.generateBtn = document.getElementById('generateBtn');
        this.cubeCountSpan = document.getElementById('cubeCount');
        this.modeSelect = document.getElementById('mode');
        this.maxDepthInput = document.getElementById('maxDepth');
        this.statusSpan = document.getElementById('status');
        this.infoX = document.getElementById('infoX');
        this.infoY = document.getElementById('infoY');
        this.infoZ = document.getElementById('infoZ');
        this.infoRow = document.getElementById('infoRow');
        this.infoCol = document.getElementById('infoCol');
        this.hiddenCanvas = document.getElementById('hiddenCanvas');
        this.hiddenCtx = this.hiddenCanvas.getContext('2d');
        this.blockPanel = document.getElementById('blockPanel');

        // مشهد three.js
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.raycaster = null;
        this.mouse = null;
        this.voxels = []; // { x, y, z, row, col, type }
        this.instancedMeshes = {}; // { type: InstancedMesh }
        this.materials = {}; // { type: Material }
        this.outlineMesh = null;
        this.selectedBlockType = null;

        this.isGenerating = false;

        this.textureLoader = new THREE.TextureLoader();
        this.textures = {};
        BLOCK_MAP.forEach(block => {
            this.textures[block.name] = this.textureLoader.load(`textures/${block.name}.png`);
        });

        this.initThree();
        this.animate();

        this.generateBtn.addEventListener('click', this.onGenerateClick.bind(this));
    }

    initThree() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000000);

        let width = this.canvas.clientWidth;
        let height = this.canvas.clientHeight;
        if (width === 0 || height === 0) {
            width = window.innerWidth * 0.6;
            height = window.innerHeight * 0.6;
        }

        this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
        this.camera.position.set(0, 40, 60);

        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(window.devicePixelRatio || 1);

        const ambient = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambient);

        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(30, 50, 30);
        this.scene.add(dirLight);

        const gridHelper = new THREE.GridHelper(80, 40, 0x444444, 0x222222);
        gridHelper.position.y = -0.5;
        this.scene.add(gridHelper);

        const outlineGeometry = new THREE.BoxGeometry(1.05, 1.05, 1.05);
        const outlineMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
        this.outlineMesh = new THREE.Mesh(outlineGeometry, outlineMaterial);
        this.outlineMesh.visible = false;
        this.scene.add(this.outlineMesh);

        this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        window.addEventListener('resize', this.onWindowResize.bind(this));
        this.renderer.domElement.addEventListener('click', this.onCanvasClick.bind(this));
    }

    onWindowResize() {
        let width = this.canvas.clientWidth;
        let height = this.canvas.clientHeight;
        if (width === 0 || height === 0) {
            width = window.innerWidth * 0.6;
            height = window.innerHeight * 0.6;
        }

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }

    animate() {
        requestAnimationFrame(this.animate.bind(this));
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }

    clearVoxels() {
        for (const type in this.instancedMeshes) {
            const mesh = this.instancedMeshes[type];
            this.scene.remove(mesh);
            mesh.geometry.dispose();
            if (this.materials[type]) {
                if (this.materials[type].map) this.materials[type].map.dispose();
                this.materials[type].dispose();
            }
        }
        this.instancedMeshes = {};
        this.materials = {};
        if (this.outlineMesh) {
            this.outlineMesh.visible = false;
        }
        this.voxels = [];
    }

    getClosestBlock(r, g, b) {
        let closestBlock = null;
        let minDistance = Infinity;

        for (const block of BLOCK_MAP) {
            const [br, bg, bb] = block.color;
            const distance = Math.sqrt(
                Math.pow(r - br, 2) + Math.pow(g - bg, 2) + Math.pow(b - bb, 2)
            );

            if (distance < minDistance) {
                minDistance = distance;
                closestBlock = block;
            }
        }
        return closestBlock;
    }

    generateVoxelsFromImage(img, gridW, gridH, mode, maxDepth) {
        this.clearVoxels();

        this.hiddenCanvas.width = gridW;
        this.hiddenCanvas.height = gridH;

        this.hiddenCtx.clearRect(0, 0, gridW, gridH);
        this.hiddenCtx.drawImage(img, 0, 0, gridW, gridH);

        let imgData;
        try {
            imgData = this.hiddenCtx.getImageData(0, 0, gridW, gridH);
        } catch (e) {
            alert('حدث خطأ أثناء قراءة بيانات الصورة.');
            console.error(e);
            this.setGenerating(false);
            return;
        }

        const data = imgData.data;
        const offsetX = -gridW / 2;
        const offsetZ = -gridH / 2;

        const voxelsByType = {};

        for (let row = 0; row < gridH; row++) {
            for (let col = 0; col < gridW; col++) {
                const index = (row * gridW + col) * 4;
                const r = data[index];
                const g = data[index + 1];
                const b = data[index + 2];
                const a = data[index + 3];

                if (a < 10) continue;

                const block = this.getClosestBlock(r, g, b);

                if (!voxelsByType[block.name]) {
                    voxelsByType[block.name] = [];
                }

                const x = offsetX + col;
                const z = offsetZ + row;

                if (mode === '2d') {
                    const y = 0;
                    voxelsByType[block.name].push({ x, y, z, row, col, type: block.name });
                } else {
                    const brightness = (r + g + b) / (3 * 255);
                    let height = Math.round(1 + brightness * (maxDepth - 1));
                    if (height < 1) height = 1;

                    for (let level = 0; level < height; level++) {
                        const y = level;
                        voxelsByType[block.name].push({ x, y, z, row, col, type: block.name });
                    }
                }
            }
        }

        let totalVoxels = 0;

        for (const type in voxelsByType) {
            const voxels = voxelsByType[type];
            if (voxels.length === 0) continue;

            totalVoxels += voxels.length;
            this.voxels.push(...voxels);

            const geometry = new THREE.BoxGeometry(1, 1, 1);
            this.materials[type] = new THREE.MeshLambertMaterial({ map: this.textures[type] });
            const mesh = new THREE.InstancedMesh(geometry, this.materials[type], voxels.length);
            mesh.name = type;

            const matrix = new THREE.Matrix4();
            for (let i = 0; i < voxels.length; i++) {
                const voxel = voxels[i];
                matrix.setPosition(voxel.x, voxel.y, voxel.z);
                mesh.setMatrixAt(i, matrix);
            }

            this.instancedMeshes[type] = mesh;
            this.scene.add(mesh);
        }

        this.cubeCountSpan.textContent = totalVoxels.toString();

        if (totalVoxels > 0) {
            this.statusSpan.textContent = 'جاهز، اضغط على مكعب لأي تفاصيل';

            const size = Math.max(gridW, gridH, maxDepth);
            this.camera.position.set(0, size * 1.2, size * 1.8);
            this.controls.target.set(0, 0, 0);
            this.controls.update();
        } else {
            this.statusSpan.textContent = 'لم يتم توليد أي مكعبات، تأكد من الصورة والإعدادات.';
        }
        this.setGenerating(false);
        this.updateBlockPanel();
    }

    updateBlockPanel() {
        this.blockPanel.innerHTML = '';

        const counts = {};
        this.voxels.forEach(voxel => {
            counts[voxel.type] = (counts[voxel.type] || 0) + 1;
        });

        for (const type in counts) {
            const count = counts[type];
            const div = document.createElement('div');
            div.className = 'block-item';
            div.dataset.type = type;
            div.innerHTML = `
                <img src="textures/${type}.png" />
                <span>${type}</span>
                <span>(${count})</span>
            `;
            div.addEventListener('click', () => this.highlightBlocksByType(type));
            this.blockPanel.appendChild(div);
        }
    }

    highlightBlocksByType(type) {
        if (this.selectedBlockType === type) {
            this.selectedBlockType = null;
            this.materials[type].color.set(0xffffff);
        } else {
            if (this.selectedBlockType) {
                this.materials[this.selectedBlockType].color.set(0xffffff);
            }
            this.selectedBlockType = type;
            this.materials[type].color.set(0xff0000);
        }
    }

    setGenerating(isGenerating) {
        this.isGenerating = isGenerating;
        this.generateBtn.disabled = isGenerating;
        this.generateBtn.textContent = isGenerating ? '...جاري الإنشاء' : 'توليد المكعبات';
    }

    onGenerateClick() {
        if(this.isGenerating) return;

        const file = this.imageInput.files && this.imageInput.files[0];
        if (!file) {
            alert('اختر صورة أولاً');
            return;
        }

        let gridW = parseInt(this.gridWidthInput.value, 10);
        let gridH = parseInt(this.gridHeightInput.value, 10);

        if (isNaN(gridW) || isNaN(gridH) || gridW < 1 || gridH < 1) {
            alert('أدخل قيم صحيحة لعرض وارتفاع الشبكة.');
            return;
        }

        const mode = this.modeSelect.value;
        let maxDepth = parseInt(this.maxDepthInput.value, 10);
        if (isNaN(maxDepth) || maxDepth < 1) maxDepth = 1;

        this.setGenerating(true);

        const img = new Image();
        img.onload = () => {
            console.log('الصورة Loaded ✔');
            setTimeout(() => {
                this.generateVoxelsFromImage(img, gridW, gridH, mode, maxDepth);
            }, 10);
        };
        img.onerror = () => {
            alert('حدث خطأ في قراءة الصورة.');
            this.setGenerating(false);
        };

        img.src = URL.createObjectURL(file);
    }

    onCanvasClick(event) {
        const meshes = Object.values(this.instancedMeshes);
        if (meshes.length === 0) return;

        const rect = this.renderer.domElement.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.mouse.set(x, y);

        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObjects(meshes);

        if (intersects.length > 0) {
            const intersection = intersects[0];
            const instanceId = intersection.instanceId;
            const type = intersection.object.name;

            const voxelsOfType = this.voxels.filter(v => v.type === type);
            const voxel = voxelsOfType[instanceId];

            if (voxel) {
                this.highlightVoxel(voxel);
                this.showVoxelInfo(voxel);
            }
        } else {
            this.outlineMesh.visible = false;
        }
    }

    highlightVoxel(voxel) {
        this.outlineMesh.position.set(voxel.x, voxel.y, voxel.z);
        this.outlineMesh.visible = true;
    }

    showVoxelInfo(voxel) {
        this.statusSpan.textContent = 'مكعب محدد';
        this.infoX.textContent = voxel.x.toFixed(2);
        this.infoY.textContent = voxel.y.toFixed(2);
        this.infoZ.textContent = voxel.z.toFixed(2);
        this.infoRow.textContent = voxel.row;
        this.infoCol.textContent = voxel.col;
    }
}

// بدء التطبيق
new App();
