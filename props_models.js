/* =====================================================================
   【独立场景物体、工作台与掉落物原生 3D 建模模块：props_models.js】
   ===================================================================== */
(function () {
  if (window.PropModels) return;

  window.PropModels = {
    // 1. 【净化祭坛】（融合派）：三层石阶 + 四根黑曜石符文柱 + 双层灵性核心
    createPurificationAltar() {
      const group = new THREE.Group();
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x241f2e, roughness: 0.75, metalness: 0.25 });
      const runeMat = new THREE.MeshStandardMaterial({ color: 0x9333ea, emissive: 0x7e22ce, emissiveIntensity: 1.4 });

      const step1 = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.96, 0.14, 8), stoneMat);
      step1.position.y = 0.07;
      const step2 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.14, 8), stoneMat);
      step2.position.y = 0.21;
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 0.65, 8), stoneMat);
      pedestal.position.y = 0.60;

      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.95, 0.11), stoneMat);
        pillar.position.set(Math.cos(ang) * 0.62, 0.62, Math.sin(ang) * 0.62);
        const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), runeMat);
        tip.position.set(Math.cos(ang) * 0.62, 1.15, Math.sin(ang) * 0.62);
        group.add(pillar, tip);
      }

      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({ color: 0xe9d5ff, emissive: 0xa855f7, emissiveIntensity: 1.8 })
      );
      orb.position.y = 1.32;

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 8, 24), runeMat);
      ring.position.y = 1.32;
      ring.rotation.x = Math.PI / 3;

      group.add(step1, step2, pedestal, orb, ring);
      return { mesh: group, orb, ring };
    },

    // 2. 【武器研发台】（武器派）：工字钢架 + 实木操作台 + 金属台钳 + 悬臂工作灯
    createWeaponsWorkbench() {
      const group = new THREE.Group();
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, metalness: 0.82, roughness: 0.35 });
      const woodTopMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.7 });

      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 1.46), woodTopMat);
      tableTop.position.y = 0.86;
      const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 1.34), steelMat);
      lowerShelf.position.y = 0.24;

      [[-0.36, -0.66], [0.36, -0.66], [-0.36, 0.66], [0.36, 0.66]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.86, 0.07), steelMat);
        leg.position.set(lx, 0.43, lz);
        group.add(leg);
      });

      const viseBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), steelMat);
      viseBase.position.set(0.22, 0.96, -0.45);
      const viseScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 8), steelMat);
      viseScrew.rotation.z = Math.PI / 2;
      viseScrew.position.set(0.22, 0.98, -0.34);

      const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 8), steelMat);
      lampArm.position.set(-0.28, 1.15, 0.52);
      lampArm.rotation.z = -0.25;
      const lampShade = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.18, 12),
        new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.6, roughness: 0.3 })
      );
      lampShade.position.set(-0.14, 1.38, 0.45);
      lampShade.rotation.z = 0.4;
      const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }));
      lampBulb.position.set(-0.12, 1.32, 0.45);

      group.add(tableTop, lowerShelf, viseBase, viseScrew, lampArm, lampShade, lampBulb);
      return { mesh: group };
    },

    // 3. Level 1 仓库金属重型货架 + 木质补给箱装饰
    createWarehouseRack() {
      const group = new THREE.Group();
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x33383d, metalness: 0.75, roughness: 0.45 });
      const crateMat = new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 0.85 });

      [[-0.95, -0.35], [0.95, -0.35], [-0.95, 0.35], [0.95, 0.35]].forEach(([px, pz]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.5, 0.06), ironMat);
        post.position.set(px, 1.25, pz);
        group.add(post);
      });

      [0.2, 1.15, 2.1].forEach(sy => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.8), ironMat);
        shelf.position.y = sy;
        group.add(shelf);
      });

      const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.55), crateMat);
      crate1.position.set(-0.45, 0.50, 0);
      const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.50), crateMat);
      crate2.position.set(0.42, 1.42, 0.04);
      group.add(crate1, crate2);

      return group;
    },
    // 4. 一物一模型：所有掉落物与阵营造物独立 3D 建模
    createDropItemModel(itemId) {
      const group = new THREE.Group();

            if (itemId === 'crowbar') {
        const redSteel = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.72, roughness: 0.35 });
        const tipSteel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.22 });
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 8), redSteel);
        shaft.rotation.z = Math.PI / 2;
        const hook = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.021, 8, 14, Math.PI * 0.85), tipSteel);
        hook.position.set(0.26, -0.055, 0);
        hook.rotation.z = 0;
        const chisel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.046), tipSteel);
        chisel.position.set(-0.30, 0.014, 0);
        chisel.rotation.z = -0.26;
        group.add(shaft, hook, chisel);
      
      
      } else if (itemId === 'hound_tooth') {
        const tooth = new THREE.Mesh(
          new THREE.ConeGeometry(0.055, 0.26, 8),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, emissive: 0x334155, emissiveIntensity: 0.2 })
        );
        tooth.rotation.z = 0.45;
        group.add(tooth);
      } else if (itemId === 'beast_core') {
        const core = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.15, 0),
          new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 1.2, roughness: 0.2 })
        );
        group.add(core);
      } else if (itemId === 'serrated_blade') {
        const boneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.4 });
        const gripMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.02, 0.08), boneMat);
        blade.position.x = 0.12;
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.22, 8), gripMat);
        grip.rotation.z = Math.PI / 2;
        grip.position.x = -0.24;
        group.add(blade, grip);
      } else if (itemId === 'flash_bomb') {
        const shell = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, 0.22, 12),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 })
        );
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(0.073, 0.073, 0.05, 12),
          new THREE.MeshBasicMaterial({ color: 0xfacc15 })
        );
        group.add(shell, band);
      } else {
        // 默认微光磷粉玻璃瓶模型 (moth_dust)
        const vial = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.055, 0.20, 10),
          new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xeab308, emissiveIntensity: 1.1, transparent: true, opacity: 0.9 })
        );
        const cork = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 0.04, 8),
          new THREE.MeshStandardMaterial({ color: 0x78350f })
        );
        cork.position.y = 0.12;
        group.add(vial, cork);
      }

      return group;
    }
  };
})();
