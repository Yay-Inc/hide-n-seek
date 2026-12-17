// Hide-n-Seek: CS30 Capstone Coding Project
// Asher Waldschmidt
// 2026-27

// Where I got sky equirectangular photos: https://www.philohome.com/skycollec/skycollec.htm
// 3d Models are from OpenGameArt.org and Free3D.com, but I edited them in blender

const COMMON_WEB_COLORS = [
  "white",
  "red",
  "blue",
  "green",
  "yellow",
  "orange",
  "purple",
  "pink",
  "gray",
  "silver",
  "cyan",
  "magenta",
  "brown",
  "navy",
  "teal",
  "maroon",
  "olive",
  "coral",
  "gold"
];

const CONTROLS = "E/Double click = Pause/Resume\nMouse = Look around\nWASD/Arrow keys = Movement\nSpace bar = Jump\nQ = Show who is online\nT = Chat (press Enter to send message)\nC = Camera Zoom\nZ/X = Raise/Lower FOV\nB = Cycle sky";

let dirtImg;
let skies = [];
let skiesLightMaps = [];
let grassModel;
let treeModel;
let shroomModels;
let shroomHeights;
let rockModels = [];
let wallModels = { big: [], small: [], };
let titleModel;
let font;

let paused = true;
let chatting = false;
let message = "";

const RUN_SPEED = 20;
const WALK_SPEED = 8;
const JUMP_SPEED = -20;
const MOVE_LERP = 0.1;
const PLAYER_SIZE = 100;
let speedX = 0;
let speedY = 0;
let speedZ = 0;
let onGround = false;

let cam;
let cam2;
let camMode = 0;
let sensitivity = 1;
const ALT_CAMERA_DISTANCE = 2.5;
const RENDER_DISTANCE = 20000;
let guests;
let shared;
let lastFov = -1000;
let skyCollide = false;
let world;
let waterColor;
let grassColor;
let shroomColors = {};
let treeColors = {};
const TERRAINHEIGHT = 4000;
const WATER_LEVEL = 0;
const TERRAINRES = 200;
const MOD = 0.0002;

let my = { 
  x: 0, 
  y: -TERRAINHEIGHT, 
  z: 0, 
  fov: 75, 
  pan: 90, 
  tilt: 0, 
  color: "black",
};

class World {
  constructor(size) {
    // Generate terrain
    let terrain = new p5.Geometry();
    const side = size * 2 / TERRAINRES;

    // Get vertices from noise
    for (let i = 0; i < size * 2; i += TERRAINRES) {
      for (let j = 0; j < size * 2; j += TERRAINRES) {
        terrain.vertices.push(createVector(i - size, noise(i * MOD, j * MOD) * TERRAINHEIGHT - TERRAINHEIGHT / 2, j - size));
      }
    }

    // Stitch faces together
    for (let i = 0; i < side - 1; i++) {
      for (let j = 0; j < side - 1; j++) {
        terrain.faces.push([i * side + j, 
          i * side + j + 1, 
          i * side + j + side]);
        terrain.faces.push([i * side + j + 1 + side, 
          i * side + j + 1, 
          i * side + j + side]);
      }
    }
    
    terrain.computeNormals();
    this.terrain = terrain;

    // Collision checklist
    this.collisonPoints = [];

    // Making sure no two things are in the same spot
    this.spots = new Set();

    // Setup walls
    this.walls = [];
    let numWall = Math.floor(random(size / 1000, size / 400));

    for (let i = 0; i < numWall; i++) {
      let wall = {};

      wall.x = Math.floor(random(-size / TERRAINRES, size / TERRAINRES)) * TERRAINRES;
      wall.z = Math.floor(random(-size / TERRAINRES, size / TERRAINRES)) * TERRAINRES;
      wall.y = noise((wall.x + size) * MOD, (wall.z + size) * MOD) * TERRAINHEIGHT - TERRAINHEIGHT / 2;

      wall.yaw = random(360);

      wall.colorG = random(70, 90);

      if (!this.spots.has(String([wall.x, wall.z]))) {
        if (wall.y > -TERRAINHEIGHT / 8) {
          wall.size = "big";
          wall.model = Math.floor(random(0, 4));
        }
        else {
          wall.size = "small";
          wall.model = Math.floor(random(0, 5));
        }

        this.walls.push(wall);
        this.spots.add(String([wall.x, wall.z]));
      }
    }
    
    // Setup trees
    this.trees = [];
    let numTree = Math.floor(random(size / 200, size / 100));
    
    // Add trees with random dimensions, only above water level
    for (let i = 0; i < numTree; i++) {
      let tree = {};
      
      let height = random(800, 1500);
      tree.scale = height / treeModel.trunk.calculateBoundingBox().size.y;
      
      tree.x = Math.floor(random(-size / TERRAINRES, size / TERRAINRES)) * TERRAINRES;
      tree.z = Math.floor(random(-size / TERRAINRES, size / TERRAINRES)) * TERRAINRES;
      tree.y = noise((tree.x + size) * MOD, (tree.z + size) * MOD) * TERRAINHEIGHT - TERRAINHEIGHT / 2;

      tree.yaw = random(360);

      if (tree.y <= WATER_LEVEL && !this.spots.has(String([tree.x, tree.z]))) {
        this.trees.push(tree);
        this.spots.add(String([tree.x, tree.z]));

        // Add multiple collision point throughout
        for (let p = 0; p <= Math.floor(height / PLAYER_SIZE); p++) {
          this.collisonPoints.push(new CollisionPoint(tree.x, tree.y - p * PLAYER_SIZE, tree.z, 20 + PLAYER_SIZE / 5));
        }
      }
    }

    // Setup rocks
    this.rocks = [];
    let numRock = Math.floor(random(size / 100, size / 50));
    
    // Add rocks with random dimensions
    for (let i = 0; i < numRock; i++) {
      let rock = {};
      rock.model = Math.floor(random(0, 6));
      
      rock.x = Math.floor(random(-size / TERRAINRES, size / TERRAINRES)) * TERRAINRES;
      rock.z = Math.floor(random(-size / TERRAINRES, size / TERRAINRES)) * TERRAINRES;
      rock.y = noise((rock.x + size) * MOD, (rock.z + size) * MOD) * TERRAINHEIGHT - TERRAINHEIGHT / 2;

      rock.yaw = random(360);

      rock.shade = random(70, 130);
      
      if (!this.spots.has(String([rock.x, rock.z]))) {
        this.rocks.push(rock);
        this.spots.add(String([rock.x, rock.z]));

        // Add a big collision point at center
        this.collisonPoints.push(new CollisionPoint(rock.x, rock.y, rock.z, rockModels[rock.model].calculateBoundingBox().size.x / 2 * 100 + PLAYER_SIZE / 5));
      }
    }

    // Setup mushrooms
    this.shrooms = [];
    let numShroom = Math.floor(random(size / 60, size / 30));

    // Add mushrooms, with different models based on their elevation
    for (let i = 0; i < numShroom; i++) {
      let shroom = {};
      
      shroom.x = Math.floor(random(-size / TERRAINRES, size / TERRAINRES)) * TERRAINRES;
      shroom.z = Math.floor(random(-size / TERRAINRES, size / TERRAINRES)) * TERRAINRES;
      shroom.y = noise((shroom.x + size) * MOD, (shroom.z + size) * MOD) * TERRAINHEIGHT - TERRAINHEIGHT / 2;

      shroom.yaw = random(360);

      if (shroom.y <= WATER_LEVEL && !this.spots.has(String([shroom.x, shroom.z]))) {
        if (shroom.y > -TERRAINHEIGHT / 8) {
          shroom.model = "tall";
        }
        else if (shroom.y > -TERRAINHEIGHT / 4) {
          shroom.model = "round";
        }
        else {
          shroom.model = "flat";
        }

        this.shrooms.push(shroom);
        this.spots.add(String([shroom.x, shroom.z]));
      }
    }

    // Setup grass
    this.grass = [];

    // Add grass to some high spots
    for (let i = -size; i < size; i += TERRAINRES / 1.5) {
      for (let j = -size; j < size; j += TERRAINRES / 1.5) {
        let ground = noise((i + size) * MOD, (j + size) * MOD) * TERRAINHEIGHT - TERRAINHEIGHT / 2;
        if (ground < -TERRAINHEIGHT / 4 && random() > 0.9) {
          let blade = {};
          blade.x = i;
          blade.y = ground;
          blade.z = j;

          blade.yaw = random(360);
          
          this.grass.push(blade);
        }
      }
    }
  }
}


async function setup() {
  // connect to a p5party server
  await partyConnect(
    "wss://demoserver.p5party.org",
    "world"
  );
  
  shared = await partyLoadShared("shared", { seed: 0, trees: [], shrooms: [], rocks: [], grass: [], walls: [], collisonPoints: [], sky: -1, chat: [] });
  my = await partyLoadMyShared(my);
  guests = await partyLoadGuestShareds();

  // Load ground and sky images
  dirtImg = await loadImage("assets/dirt-texture.jpg");
  for (let i = 1; i < 16; i++) {
    skies.push(await loadImage(`assets/sky${i}.jpg`));
    skiesLightMaps.push(await loadImage(`assets/sky${i}.jpg`));
  }

  // Load 3d models
  grassModel = await loadModel("assets/ribbon_grass_tbdpec3r_ue_low.obj", true);

  for (let i = 1; i < 7; i++) {
    rockModels.push(await loadModel(`assets/rock_d_0${i}.obj`));
  }

  shroomModels = {
    flat: await loadModel("assets/shrooms_flat.obj", true),
    round: await loadModel("assets/shrooms_round.obj", true),
    tall: await loadModel("assets/shrooms_tall.obj", true),
  };

  shroomHeights = {
    flat: shroomModels.flat.calculateBoundingBox().size.y * 2 / 5,
    round: shroomModels.round.calculateBoundingBox().size.y * 2 / 5,
    tall: shroomModels.tall.calculateBoundingBox().size.y * 2 / 5,
  };

  treeModel = {
    trunk: await loadModel("assets/MapleTreeStem.obj"),
    leaves: await loadModel("assets/MapleTreeLeaves.obj"),
  };

  for (let i = 0; i < 4; i++) {
    let wall = await loadModel(`assets/wall_${i}.obj`);
    wallModels.big.push(wall);
  }
  for (let i = 4; i < 9; i++) {
    let wall = await loadModel(`assets/wall_${i}.obj`);
    wallModels.small.push(wall);
  }

  font = await loadFont("assets/Genjibold.otf");

  createCanvas(windowWidth, windowHeight, WEBGL);

  angleMode(DEGREES);

  waterColor = color(0, 0, 255, 180);

  grassColor = color(50, 110, 30);

  shroomColors.tall = color(69, 77, 33);
  shroomColors.round = color(97, 33, 38);
  shroomColors.flat = color(184, 145, 94);
  
  treeColors.trunk = color(80, 50, 10);
  treeColors.leaves = color(40, 100, 40);

  titleModel = font.textToModel("HIDE-N-SEEK", 0, 0, { extrude: 2, sampleFactor: 3 });
  titleModel.normalize();

  if (shared.seed === 0) {
    shared.seed = Math.floor(random(1, 100));
  }
  noiseSeed(shared.seed);

  if (shared.sky === -1) {
    shared.sky = Math.floor(random(0, skies.length));
  }
  for (let map of skiesLightMaps) {
    map.filter(THRESHOLD, 0.9);
  }

  // Generate world
  world = new World(RENDER_DISTANCE);
  if (partyIsHost()) {
    shared.trees = world.trees;
    shared.shrooms = world.shrooms;
    shared.rocks = world.rocks;
    shared.grass = world.grass;
    shared.walls = world.walls;
    shared.collisonPoints = world.collisonPoints;
  }

  my.color = COMMON_WEB_COLORS[Math.floor(Math.random() * COMMON_WEB_COLORS.length)];
  
  cam2 = createCamera();
  cam = createCamera();
  cam.setPosition(my.x, my.y - PLAYER_SIZE, my.z);
  cam.perspective(my.fov, width / height, 5, RENDER_DISTANCE * 2);

  background(120);
}

function draw() {
  // Check if paused
  if (!paused) {
    lights();
    imageLight(skiesLightMaps[shared.sky]);
    checkMoveInput();
    updateCam();
    scene();
    hud();
  }
  else {
    pauseScreen();
  }
}

function keyPressed() {  
  if (chatting) {
    // Send chat message
    if (key === "Enter") {
      if (shared.chat.length > 10) {
        shared.chat.pop();
      }
      if (message.length > 0) {
        shared.chat.splice(0, 0, { text: message, color: my.color });
      }
      chatting = false;
      message = "";
    }
    else if (key === "Backspace") {
      message = message.slice(0, -1);
    }
    else if (key.length === 1) {
      message += key;
    }
  }
  else {
    // Switch sky
    if (key.toLowerCase() === "b") {
      if (shared.sky < skies.length - 1) {
        shared.sky++;
      }
      else {
        shared.sky = 0;
      }
    }

    // Pause
    else if (key.toLowerCase() === "e") {
      doubleClicked();
    }

    // Chat
    else if (key.toLowerCase() === "t") {
      chatting = true;
    }

    // Switch camera
    else if (key.toLowerCase() === "r") {
      if (camMode !== 2) {
        camMode++;
      }
      else {
        camMode = 0;
      }
    }

    // Increase FOV
    else if (key.toLowerCase() === "z" && my.fov < 120) {
      my.fov += 5;
      lastFov = millis();
    }

    // Decrease FOV
    else if (key.toLowerCase() === "x" && my.fov > 25) {
      my.fov -= 5;
      lastFov = millis();
    }
  }
}

function doubleClicked() {
  // Browsers require a mouse input to lock pointer
  if (paused) {
    paused = false;
    requestPointerLock();
  }
  else {
    paused = true;
    exitPointerLock();
  }
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function checkMoveInput() {
  let accelX = 0;
  let accelY = 1; // gravity
  let accelZ = 0;

  if (!chatting) {
    // Forward and Back
    if (keyIsDown("w") || keyIsDown("W") || keyIsDown(UP_ARROW)) {
      accelZ = -RUN_SPEED;
  
    }
    else if (keyIsDown("s") || keyIsDown(DOWN_ARROW)) {
      accelZ = WALK_SPEED;
    }

    // Strafe
    if (keyIsDown("a") || keyIsDown(LEFT_ARROW)) {
      accelX = -WALK_SPEED;
    }
    else if (keyIsDown("d") || keyIsDown(RIGHT_ARROW)) {
      accelX = WALK_SPEED;
    }
    
    // Jump
    if (keyIsDown("Space") && onGround) {
      speedY = JUMP_SPEED;
    }
  }
  
  // Gets rotated movement vector
  let rotated = createVector(accelX, accelZ);
  rotated.rotate(my.pan - 90);

  speedX = lerp(speedX, rotated.x, MOVE_LERP);
  if (Math.abs(speedX) < 0.001) {
    speedX = 0;
  }
  speedY += accelY;
  speedZ = lerp(speedZ, rotated.y, MOVE_LERP);
  if (Math.abs(speedZ) < 0.001) {
    speedZ = 0;
  }

  // Check for collisions
  let fixedMovement = checkCollision(my.x, my.y, my.z, speedX, speedY, speedZ);
  speedX = fixedMovement.speed.x;
  speedY = fixedMovement.speed.y;
  speedZ = fixedMovement.speed.z;

  my.x += speedX + fixedMovement.tweak.x;
  my.y += speedY + fixedMovement.tweak.y;
  my.z += speedZ + fixedMovement.tweak.z;
}

class CollisionPoint {
  constructor(x, y, z, radius) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.radius = radius;
  }
}

function checkCollision(x, y, z, dx, dy, dz) {
// ground collision
  const ground = noise((x + dx + RENDER_DISTANCE) * MOD, (z + dz + RENDER_DISTANCE) * MOD) * TERRAINHEIGHT - TERRAINHEIGHT / 2;
  if (y + dy >= ground) {
    onGround = true;
    dy = ground - y;
  }
  else {
    onGround = false;
  }
  
  // let fixedMovement = createVector(dx, dy, dz);
  
  // // Check sky
  // if (dist(0, 0, 0, x, y, z) > RENDER_DISTANCE - PLAYER_SIZE * 6) {
  //   let toInsideSky = createVector(dist(0, 0, 0, x, y, z) - (RENDER_DISTANCE - PLAYER_SIZE * 6), 0);
  //   toInsideSky.setHeading(180 + createVector(x, z).heading());
  //   fixedMovement.add(createVector(toInsideSky.x, 0, toInsideSky.y));
    
  //   skyCollide = true;
  // }
  // else {
  //   skyCollide = false;
  // }
  
  // return fixedMovement;

  const p1 = createVector(x, y, z);
  
  let tweak = createVector(0, 0, 0);

  // object collisions
  for (const colPoint of shared.collisonPoints) {
    let di = createVector(p1.x + dx - colPoint.x, p1.y + dy - colPoint.y, p1.z + dz - colPoint.z);
    
    if (di.mag() < colPoint.radius) {
      let addX = 0;
      let addY = 0;
      let addZ = 0;

      if (y < colPoint.y - colPoint.radius / 3) {
        addY = -1;
      }
      else {
        addX = di.x - colPoint.x;
        addZ = di.z - colPoint.z;
      }

      // this math was thought up by Mr. Schellenberg
      let a = addX * addX + addY * addY + addZ * addZ;
      let b = 2 * di.x * addX + 2 * di.y * addY + 2 * di.z * addZ;
      let c = di.x * di.x + di.y * di.y + di.z * di.z - colPoint.radius * colPoint.radius;

      // progress along line where intersections are (these could be undefined)
      let tPlus = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
      let tMinus = (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a);

      let t;
      if (Math.abs(tPlus) < Math.abs(tMinus)) {
        t = tPlus;
      }
      else {
        t = tMinus;
      }

      tweak.x += addX * t;
      tweak.y += addY * t;
      tweak.z += addZ * t;
    }

    
    // // distance from center of collision point
    // let f = createVector(p1.x - colPoint.x, p1.y - colPoint.y, p1.z - colPoint.z);

    // // this math was thought up by Mr. Schellenberg
    // let a = dx * dx + dy * dy + dz * dz;
    // let b = 2 * f.x * dx + 2 * f.y * dy + 2 * f.z * dz;
    // let c = f.x * f.x + f.y * f.y + f.z * f.z - colPoint.radius * colPoint.radius;

    // // progress along line where intersections are (these could be undefined)
    // let tPlus = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
    // let tMinus = (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a);
    
    // // find appropriate t if any
    // if (!tPlus || tPlus > 1 || f.mag() >= colPoint.radius && tPlus < 0) {
    //   tPlus = 1;
    // }
    // if (!tMinus || tMinus > 1 || f.mag() >= colPoint.radius && tMinus < 0) {
    //   tMinus = 1;
    // }

    // let t;
    // if (Math.abs(tPlus) < Math.abs(tMinus)) {
    //   t = tPlus;
    // }
    // else {
    //   t = tMinus;
    // }

    // // if (Math.abs(t) < 0.001) {
    // //   t = 0;
    // // }
    
    // // if (t !== 1) {
    // //   t -= 0.01;
    // // }

    // // apply progress
    // if (t !== 1 && y < colPoint.y - colPoint.radius / 3) {
    //   dy *= t;
    //   onGround = true;
    // }
    // else {
    //   dx *= t;
    //   dz *= t;
    // }

    // // dx *= t;
    // // dy *= t;
    // // dz *= t;
  }

  return { speed: createVector(dx, dy, dz), tweak: tweak };
}

function updateCam() {
  cam.setPosition(my.x, my.y - PLAYER_SIZE, my.z);
  
  // Rotate camera based on mouse movements
  cam.pan(-movedX / 4 * sensitivity);
  if (cam.centerY < 795 + my.y - PLAYER_SIZE && movedY > 0 || cam.centerY > -795 + my.y - PLAYER_SIZE && movedY < 0) {
    cam.tilt(movedY / 4 * sensitivity);
  }

  // found this math here: https://editor.p5js.org/rjgilmour/sketches/DKDWmmvrm
  my.pan = atan2(cam.eyeZ - cam.centerZ, cam.eyeX - cam.centerX);
  my.tilt = atan2(cam.eyeY - cam.centerY, dist(cam.centerX, cam.centerZ, cam.eyeX, cam.eyeZ));

  // Update perspective
  if (keyIsDown("c") && !chatting) {
    cam.perspective(15, width / height, 10, RENDER_DISTANCE * 2);
  }
  else {
    cam.perspective(my.fov, width / height, 10, RENDER_DISTANCE * 2);
  }

  if (camMode === 1) {
    cam.move(0, 0, PLAYER_SIZE * ALT_CAMERA_DISTANCE);
    setCamera(cam);
  }
  else if (camMode === 2) {
    let cam2 = createCamera();
    cam2.set(cam);
    cam2.pan(180);
    cam2.move(0, 0, PLAYER_SIZE * ALT_CAMERA_DISTANCE);
    setCamera(cam2);
  }
  else {
    setCamera(cam);
  }
  
}

function pauseScreen() {
  cam.perspective(60, width / height, 1, 1000);
  setCamera(cam);
  
  background(120);
  textAlign(CENTER);
  textSize(60);
  textFont(font);
  fill(255);

  translate(cam.eyeX, cam.eyeY, cam.eyeZ);
  rotateY(-my.pan);
  rotateZ(my.tilt + 180);
  translate(400, 0, 0);
  rotateY(-90);
  rotateZ(180);
  
  translate(0, -60, 0);
  text("PAUSED", 0, 0);

  translate(0, 50, 0);
  textSize(30);
  text("Controls:", 0, 0);

  translate(0, 20, 0);
  textSize(10);
  text(CONTROLS, 0, 0);
}

function scene() {
  background(220);
  noStroke();

  drawSky();  
  drawTerrain();
  drawFlora();
  drawPeople();
  drawWater();
  if (keyIsDown("f")) {
    drawCollisionPoints();
  }
}

function drawSky() {
  // Draw the sky
  push();
  texture(skies[shared.sky]);
  sphere(RENDER_DISTANCE - 500, 100);
  pop();
  
  // Draw title
  push();
  fill(my.color);
  rotateX(60);
  translate(0, -RENDER_DISTANCE / 1.1, 0);
  rotateX(-90);
  scale(60);
  model(titleModel);
  pop();
}

function drawTerrain() {
  // Draw the ground
  push();
  texture(dirtImg);
  model(world.terrain);
  pop();
  
  // Draw rocks
  for (let i = 0; i < shared.rocks.length; i++) {
    let rock = shared.rocks[i];
    
    push();
    translate(rock.x, rock.y, rock.z);
    rotateY(rock.yaw);
    fill(rock.shade);
    scale(100);
    model(rockModels[rock.model]);
    pop();
  }

  // Draw walls
  for (let i = 0; i < shared.walls.length; i++) {
    let wall = shared.walls[i];

    push();
    translate(wall.x, wall.y, wall.z);
    rotateX(180);
    rotateY(wall.yaw);
    fill(color(70, wall.colorG, 70));
    model(wallModels[wall.size][wall.model]);
    pop();
  }
}

function drawFlora() {
  // Draw trees
  for (let i = 0; i < shared.trees.length; i++) {
    let tree = shared.trees[i];
    
    // Trunk
    push();
    translate(tree.x, tree.y, tree.z);
    rotateX(180);
    rotateY(tree.yaw);
    scale(tree.scale);
    fill(treeColors.trunk);
    model(treeModel.trunk);

    // Leaves
    fill(treeColors.leaves);
    model(treeModel.leaves);
    pop();
    
  }

  // Draw mushrooms
  for (let i = 0; i < shared.shrooms.length; i++) {
    let shroom = shared.shrooms[i];

    // Get in position
    push();
    translate(shroom.x, shroom.y, shroom.z);
    rotateX(180);

    // Make height right based off model
    scale(0.6);
    translate(0, shroomHeights[shroom.model], 0);
    rotateY(shroom.yaw);
    fill(shroomColors[shroom.model]);
    model(shroomModels[shroom.model]);
    pop();
  }

  // Draw grass
  for (let i = 0; i < shared.grass.length; i++) {
    let blade = shared.grass[i];

    push();
    translate(blade.x, blade.y, blade.z);
    rotateY(blade.yaw);
    fill(grassColor);
    model(grassModel);
    pop();
  }
}

function drawPeople() {
  for (const guest of guests) {
    if (guest !== my || camMode !== 0) { 
      push();
      fill(guest.color);
      
      // Body
      translate(guest.x, guest.y - PLAYER_SIZE / 2, guest.z);
      rotateY(-guest.pan + 180);
      cylinder(PLAYER_SIZE / 5, PLAYER_SIZE);

      // Head
      translate(0, -PLAYER_SIZE / 2, 0);
      rotateZ(-guest.tilt);
      box(PLAYER_SIZE / 2);

      // Eyes
      fill(0);
      translate(PLAYER_SIZE / 4, 0, PLAYER_SIZE / 8);
      sphere(PLAYER_SIZE / 16);
      translate(0, 0, -PLAYER_SIZE / 4);
      sphere(PLAYER_SIZE / 16);

      pop();
    }
  }
}

function drawWater() {
  push();
  fill(waterColor);
  translate(0, WATER_LEVEL, 0);
  rotateX(-90);
  plane(RENDER_DISTANCE * 2);
  pop();

  // Add filter if under water
  if (my.y - PLAYER_SIZE > 0) {
    push();
    fill(0, 0, 255, 80);
    translate(cam.eyeX, cam.eyeY, cam.eyeZ);
    rotateY(-my.pan);
    rotateZ(my.tilt + 180);
    translate(15, 0, 0);
    rotateY(-90);
    rotateZ(180);
    if (camMode !== 2) {
      plane(10000);
    }
    else {
      rotateY(180);
      translate(0, 0, PLAYER_SIZE * ALT_CAMERA_DISTANCE - 30);
      plane(10000);
    }
    pop();
  }
}

function drawCollisionPoints() {
  for (let point of shared.collisonPoints) {
    push();
    translate(point.x, point.y, point.z);
    fill("red");
    sphere(point.radius);
    pop();
  }
}

function hud() {
  clearDepth();

  push();
  // Setup for 2D drawing
  translate(cam.eyeX, cam.eyeY, cam.eyeZ);
  rotateY(-my.pan);
  rotateZ(my.tilt + 180);
  if (keyIsDown("c") && !chatting) {
    translate(200 / tan(15 / 2), 0, 0);
  }
  else {
    translate(200 / tan(my.fov / 2), 0, 0);
  }
  rotateY(-90);
  rotateZ(180);

  noFill();
  stroke(255);

  drawUtilities();

  textAlign(CENTER);
  textFont(font);
  fill(255);

  drawAlerts();

  textAlign(LEFT);
  fill(my.color);
  textSize(15);

  drawChat();
  
  fill(255);

  if (keyIsDown("q")) {
    drawOnlineList();
  }

  pop();
}

function drawUtilities() {
  // Crosshair
  if (camMode === 0) {
    circle(0, 0, 10);
    if (keyIsDown("c") && !chatting) {
      circle(0, 0, 40);
    }
  }
}

function drawAlerts() {
  if (skyCollide) {
    translate(0, 60, 0);
    textSize(20);
    text("Out of Bounds", 0, 0);
    translate(0, -60, 0);
  }

  if (lastFov + 1000 > millis()) {
    translate(100, -60, 0);
    textSize(30);
    text(`FOV: ${my.fov}`, 0, 0);
    translate(-100, 60, 0);
  }
}

function drawChat() {
  if (chatting) {
    textAlign(CENTER);
    translate(0, 60, 0);
    textSize(20);
    text("Chatting...", 0, 0);
    translate(0, -60, 0);
    textAlign(LEFT);
    translate(-width / 6, height / 7.3, 0);
    textSize(15);
    text(message, 0, 0);
    translate(-20, -7, 0);
    noStroke();
    rect(0, 0, 16, 5);
    translate(20, 7, 0);
    translate(width / 6, -height / 7.3, 0);
  }

  translate(-width / 6, height / 7.3, 0);
  for (let i = 0; i < shared.chat.length; i++) {
    translate(0, -18 * (i + 1), 0);
    fill(shared.chat[i].color);
    text(shared.chat[i].color.charAt(0).toUpperCase() + shared.chat[i].color.slice(1) + ": " + shared.chat[i].text, 0, 0);
    translate(0, 18 * (i + 1), 0);
  }
  translate(width / 6, -height / 7.3, 0);
}

function drawOnlineList() {
  translate(-width / 9, -height / 9, 0);
  textSize(30);
  text("Online:", 0, 0);
  
  textSize(20);
  translate(0, 30, 0);
  fill(my.color);
  text(`${my.color.charAt(0).toUpperCase() + my.color.slice(1)} (You)`, 0, 0);
  
  for (const guest of guests) {
    if (guest !== my) {
      translate(0, 30, 0);
      fill(guest.color);
      text(guest.color.charAt(0).toUpperCase() + guest.color.slice(1), 0, 0);
    }
  }
}
