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

        // مشهد three.js
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.raycaster = null;
        this.mouse = null;
        this.voxels = []; // { x, y, z, row, col, color }
        this.instancedMesh = null;
        this.outlineMesh = null;

        this.isGenerating = false;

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
        if (this.instancedMesh) {
            this.scene.remove(this.instancedMesh);
            this.instancedMesh.geometry.dispose();
            this.instancedMesh.material.dispose();
            this.instancedMesh = null;
        }
        if (this.outlineMesh) {
            this.outlineMesh.visible = false;
        }
        this.voxels = [];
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

        const tempVoxels = [];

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
                    tempVoxels.push({ x, y, z, row, col, color });
                } else {
                    const brightness = (r + g + b) / (3 * 255);
                    let height = Math.round(1 + brightness * (maxDepth - 1));
                    if (height < 1) height = 1;

                    for (let level = 0; level < height; level++) {
                        const y = level;
                        tempVoxels.push({ x, y, z, row, col, color });
                    }
                }
            }
        }

        this.voxels = tempVoxels;

        if (this.voxels.length > 0) {
            const geometry = new THREE.BoxGeometry(1, 1, 1);
            const material = new THREE.MeshLambertMaterial();
            this.instancedMesh = new THREE.InstancedMesh(geometry, material, this.voxels.length);

            const matrix = new THREE.Matrix4();
            const color = new THREE.Color();

            for (let i = 0; i < this.voxels.length; i++) {
                const voxel = this.voxels[i];
                matrix.setPosition(voxel.x, voxel.y, voxel.z);
                this.instancedMesh.setMatrixAt(i, matrix);
                this.instancedMesh.setColorAt(i, voxel.color);
            }

            this.scene.add(this.instancedMesh);
        }

        this.cubeCountSpan.textContent = this.voxels.length.toString();

        if (this.voxels.length > 0) {
            this.statusSpan.textContent = 'جاهز، اضغط على مكعب لأي تفاصيل';

            const size = Math.max(gridW, gridH, maxDepth);
            this.camera.position.set(0, size * 1.2, size * 1.8);
            this.controls.target.set(0, 0, 0);
            this.controls.update();
        } else {
            this.statusSpan.textContent = 'لم يتم توليد أي مكعبات، تأكد من الصورة والإعدادات.';
        }
        this.setGenerating(false);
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
        if (!this.instancedMesh) return;

        const rect = this.renderer.domElement.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.mouse.set(x, y);

        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObject(this.instancedMesh);

        if (intersects.length > 0) {
            const instanceId = intersects[0].instanceId;
            const voxel = this.voxels[instanceId];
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
