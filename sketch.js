// Hide-n-Seek: CS30 Capstone Coding Project
// Asher Waldschmidt
// 2026-2027

// Where I got sky equirectangular photos: https://www.philohome.com/skycollec/skycollec.htm
// 3d Models are from OpenGameArt.org and Free3D.com, but I edited them in blender

const SECOND = 1000;
const MINUTE = SECOND * 60;

const COMMON_WEB_COLORS = [
  "red",
  "blue",
  "green",
  "yellow",
  "orange",
  "purple",
  "pink",
  "cyan",
  "magenta",
  "navy",
  "teal",
  "maroon",
  "olive",
  "coral",
  "gold",
  "lime",
];

const CONTROLS = "E/Double click = Pause/Resume\nMouse = Look around\nWASD/Arrow keys = Movement\nSpace bar = Jump\nQ = Show who is online\nT = Chat (press Enter to send message)\nR = Change camera view\nC = Camera Zoom\nZ/X = Raise/Lower FOV";

let dirtImg;
let skies = [];
let skiesLightMaps = [];
let grassModel;
let treeModel;
let shroomModels;
let shroomHeights;
let rockModels = [];
let wallModels = { big: [], small: [], };
const WALL_THICKNESS = 50;
let titleModel;
let font;

let paused = true;
let chatting = false;
let message = "";
let spotting = false;
let frozenMy;
let frozenGuests;
let spottingButtonHover = -1;

const RUN_SPEED = 20;
const WALK_SPEED = 8;
const JUMP_SPEED = -20;
const MOVE_LERP = 0.1;
const PLAYER_SIZE = 100;
const PLAYER_RADIUS = PLAYER_SIZE / 5;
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
const GAME_TIME_LIMIT = MINUTE * 3;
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
  seeker: false,
  spectator: true,
  ready: false,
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
          wall.model = Math.floor(random(0, 2));
          
          let bbox = wallModels.big[wall.model].calculateBoundingBox();
          // add collision point
          if (wall.model === 0) {
            // add four sides of box
            let add = createVector(bbox.size.x / 2 - WALL_THICKNESS / 2, bbox.size.z / 2 - WALL_THICKNESS / 2);
            wall.yaw = 0;

            this.collisonPoints.push(new CollisionPoint(wall.x + add.x, wall.y, wall.z, "wall", { width: bbox.size.z + PLAYER_RADIUS * 2, height: bbox.size.y, yaw: wall.yaw + 90 }));
            this.collisonPoints.push(new CollisionPoint(wall.x - add.x, wall.y, wall.z, "wall", { width: bbox.size.z + PLAYER_RADIUS * 2, height: bbox.size.y, yaw: wall.yaw - 90 }));
            this.collisonPoints.push(new CollisionPoint(wall.x, wall.y, wall.z + add.y, "wall", { width: bbox.size.x + PLAYER_RADIUS * 2, height: bbox.size.y, yaw: wall.yaw }));
            this.collisonPoints.push(new CollisionPoint(wall.x, wall.y, wall.z - add.y, "wall", { width: bbox.size.x + PLAYER_RADIUS * 2, height: bbox.size.y, yaw: wall.yaw }));
          }
          else {
            this.collisonPoints.push(new CollisionPoint(wall.x, wall.y, wall.z, "wall", { width: bbox.size.x + PLAYER_RADIUS * 2, height: bbox.size.y, yaw: wall.yaw }));
          }
        }
        else {
          wall.size = "small";
          wall.model = Math.floor(random(0, 5));

          let bbox = wallModels.small[wall.model].calculateBoundingBox();
          // add collision point
          this.collisonPoints.push(new CollisionPoint(wall.x, wall.y, wall.z, "wall", { width: bbox.size.x + PLAYER_RADIUS * 2, height: bbox.size.y, yaw: wall.yaw }));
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

        // Add collision point
        this.collisonPoints.push(new CollisionPoint(tree.x, tree.y, tree.z, "cylinder", { radius: 20 + PLAYER_RADIUS, height: height }));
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
        this.collisonPoints.push(new CollisionPoint(rock.x, rock.y, rock.z, "sphere", { radius: rockModels[rock.model].calculateBoundingBox().size.x / 2 * 100 + PLAYER_RADIUS }));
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
  
  shared = await partyLoadShared("shared", { seed: 0, trees: [], shrooms: [], rocks: [], grass: [], walls: [], collisonPoints: [], sky: -1, chat: [], announcement: { text: "", time: 0 }, game: { going: false, time: 0 }, });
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

  for (let i = 0; i < 4; i += 2) {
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

  let availableColors = COMMON_WEB_COLORS;
  for (const guest of guests) {
    if (availableColors.includes(guest.color)) {
      availableColors.splice(availableColors.indexOf(guest.color), 1);
    }
  }
  my.color = availableColors[Math.floor(Math.random() * availableColors.length)];
  
  cam2 = createCamera();
  cam = createCamera();
  cam.setPosition(my.x, my.y - PLAYER_SIZE, my.z);
  cam.perspective(my.fov, width / height, 5, RENDER_DISTANCE * 2);

  background(120);
}

function draw() {
  // Do server things if host
  if (partyIsHost()) {
    doServerThings();
  }
  
  // Check if paused or spotting
  if (paused) {
    pauseScreen();
  }
  else if (spotting) {
    lights();
    imageLight(skiesLightMaps[shared.sky]);
    scene();
    spot();
  }
  else {
    lights();
    imageLight(skiesLightMaps[shared.sky]);
    checkMoveInput();
    updateCam();
    scene();
    hud();
  }
}

function doServerThings() {
  if (!shared.game.going) {
    // Check if everyone is ready
    let allReady = true;
    for (const guest of guests) {
      allReady = allReady && guest.ready;
    }
    if (allReady && guests.length > 1) {
      // Start game
      shared.game.going = true;
      shared.game.time = Date.now();

      // Choose random seeker and update players
      let seeker = Math.floor(random(guests.length));
      for (let guest of guests) {
        guest.spectator = false;
        guest.ready = false;
        if (guests.indexOf(guest) === seeker) {
          guest.seeker = true;
        }
      }
    }
  }
  else {
    // Check if game should end
    if (Date.now() - shared.game.time > GAME_TIME_LIMIT) {
      // Hiders win
      shared.announcement.text = `THE HIDERS WON! ${guests.find(guest => guest.seeker).color} ran out of time.`;
    }
    else if (guests.filter(guest => !guest.seeker && !guest.spectator).length === 0) {
      // Seeker wins
      shared.announcement.text = `${guests.find(guest => guest.seeker).color} WON! They found all the hiders.`;
    }
    else {
      return;
    }

    shared.announcement.time = Date.now();

    shared.game.going = false;

    for (let guest of guests) {
      guest.spectator = true;
      guest.seeker = false;
    }
  }
}

function keyPressed() {  
  if (!paused) {
    if (chatting && !my.spectator) {
      // Send chat message
      if (key === "Enter") {
        if (message.length > 0) {
          if (shared.chat.length > 10) {
            shared.chat.pop();
          }
          shared.chat.splice(0, 0, { text: message, color: my.color });
        }
        chatting = false;
        requestPointerLock();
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
      if (key.toLowerCase() === "b" && partyIsHost() && !my.spectator) {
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
      else if (key.toLowerCase() === "t" && !my.spectator) {
        chatting = true;
        exitPointerLock();
        if (camMode === 2) {
          camMode = 0;
        }
      }

      // Switch camera
      else if (key.toLowerCase() === "r" && !my.spectator) {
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

      // Spot someone
      else if (key.toLowerCase() === "f" && my.seeker) {
        if (spotting) {
          spotting = false;
          requestPointerLock();
        }
        else {
          spotting = true;
          frozenMy = {...my};
          frozenGuests = guests.filter(guest => !guest.seeker && !guest.spectator);

          if (camMode === 2) {
            camMode = 0;
          }
          exitPointerLock();
        }
      }
    }
  }
  else if (key.toLowerCase() === "e") {
    doubleClicked();
  }
}

function doubleClicked() {
  // Browsers require a mouse input to lock pointer the first time
  if (paused) {
    paused = false;
    if (!spotting) {
      requestPointerLock();
    }
    else {
      updateCam();
    }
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
    if (keyIsDown("Space") && (onGround || my.spectator)) {
      speedY = JUMP_SPEED;
    }
  }
  
  // Gets rotated movement vector
  let rotated = createVector(accelX, accelZ);
  rotated.rotate(my.pan - 90);

  speedX = lerp(speedX, rotated.x, MOVE_LERP);

  speedY += accelY;

  speedZ = lerp(speedZ, rotated.y, MOVE_LERP);

  // Check for collisions
  let fixedMovement = checkCollision(my.x, my.y, my.z, speedX, speedY, speedZ);
  speedX = fixedMovement.x;
  speedY = fixedMovement.y;
  speedZ = fixedMovement.z;

  my.x += speedX;
  my.y += speedY;
  my.z += speedZ;
}

class CollisionPoint {
  constructor(x, y, z, type, sizeOb) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.type = type;
    this.sizeOb = sizeOb;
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

  let si = createVector(x + dx, y + dy, z + dz);
  
  // sky collision
  if (si.mag() > RENDER_DISTANCE - PLAYER_SIZE * 6) {
    let addX = si.x;
    let addY = si.y;
    let addZ = si.z;

    // this math was thought up by Mr. Schellenberg
    let a = addX * addX + addY * addY + addZ * addZ;
    let b = 2 * si.x * addX + 2 * si.y * addY + 2 * si.z * addZ;
    let c = si.x * si.x + si.y * si.y + si.z * si.z - (RENDER_DISTANCE - PLAYER_SIZE * 6) * (RENDER_DISTANCE - PLAYER_SIZE * 6);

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

    dx += addX * t;
    dy += addY * t;
    dz += addZ * t;
    
    skyCollide = true;
  }
  else {
    skyCollide = false;
  }

  // object collisions
  for (const colPoint of shared.collisonPoints) {
    let di = createVector(x + dx - colPoint.x, y + dy - colPoint.y, z + dz - colPoint.z);
    
    if (colPoint.type === "sphere") {
      if (di.mag() < colPoint.sizeOb.radius) {
        let addX = 0;
        let addY = 0;
        let addZ = 0;

        if (y < colPoint.y - colPoint.sizeOb.radius / 2) {
          addY = di.y;
          onGround = true;
        }
        else if (y > colPoint.y + colPoint.sizeOb.radius / 2) {
          addY = di.y;
          addX = di.x;
          addZ = di.z;
        }
        else {
          addX = di.x;
          addZ = di.z;
        }

        // this math was thought up by Mr. Schellenberg
        let a = addX * addX + addY * addY + addZ * addZ;
        let b = 2 * di.x * addX + 2 * di.y * addY + 2 * di.z * addZ;
        let c = di.x * di.x + di.y * di.y + di.z * di.z - colPoint.sizeOb.radius * colPoint.sizeOb.radius;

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

        dx += addX * t;
        dy += addY * t;
        dz += addZ * t;
      }
    }
    else if (colPoint.type === "cylinder") {
      if (dist(0, 0, di.x, di.z) < colPoint.sizeOb.radius && y + dy < colPoint.y && y + dy > colPoint.y - colPoint.sizeOb.height) {
        let addX = di.x;
        let addZ = di.z;

        // this math was thought up by Mr. Schellenberg
        let a = addX * addX + addZ * addZ;
        let b = 2 * di.x * addX + 2 * di.z * addZ;
        let c = di.x * di.x + di.z * di.z - colPoint.sizeOb.radius * colPoint.sizeOb.radius;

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

        dx += addX * t;
        dz += addZ * t;
      }
    }
    else if (colPoint.type === "wall") {
      if (y + dy <= colPoint.y + colPoint.sizeOb.height / 2 + PLAYER_SIZE && y + dy >= colPoint.y - colPoint.sizeOb.height / 2) {
        // now ri.y === di.z etc
        let ri = createVector(x + dx - colPoint.x, z + dz - colPoint.z);
        let r = createVector(x - colPoint.x, z - colPoint.z);
        ri.rotate(-colPoint.sizeOb.yaw);
        r.rotate(-colPoint.sizeOb.yaw);

        if ((ri.y > -(WALL_THICKNESS / 2 + PLAYER_RADIUS) && ri.y < WALL_THICKNESS / 2 + PLAYER_RADIUS || r.y > 0 && ri.y < 0 || r.y < 0 && ri.y > 0) && ri.x > -colPoint.sizeOb.width / 2 && ri.x < colPoint.sizeOb.width / 2) {
          if (y >= colPoint.y + colPoint.sizeOb.height / 2 + PLAYER_SIZE) {
            let addY = colPoint.sizeOb.height / 2 + PLAYER_SIZE - (y + dy - colPoint.y);
            dy += addY;
          }
          else if (y <= colPoint.y - colPoint.sizeOb.height / 2) {
            let addY = -colPoint.sizeOb.height / 2 - (y + dy - colPoint.y);
            dy += addY;
            onGround = true;
          }
          else {
            let add = createVector(0, 0);
            if (r.x >= colPoint.sizeOb.width / 2) {
              add.x = colPoint.sizeOb.width / 2 - ri.x + 0.1;
            }
            else if (r.x <= -colPoint.sizeOb.width / 2) {
              add.x = -colPoint.sizeOb.width / 2 - ri.x - 0.1;
            }
            
            if (r.y >= WALL_THICKNESS / 2 + PLAYER_RADIUS) {
              add.y = WALL_THICKNESS / 2 + PLAYER_RADIUS - ri.y + 0.1;
            }
            else if (r.y <= -(WALL_THICKNESS / 2 + PLAYER_RADIUS)){
              add.y = -(WALL_THICKNESS / 2 + PLAYER_RADIUS) - ri.y - 0.1;
            }

            add.rotate(colPoint.sizeOb.yaw);
            dx += add.x;
            dz += add.y;
          }
        }
      }
    }
  }

  if (Math.abs(dx) < 0.00001) {
    dx = 0;
  }
  if (Math.abs(dy) < 0.00001) {
    dy = 0;
  }
  if (Math.abs(dz) < 0.00001) {
    dz = 0;
  }

  return createVector(dx, dy, dz);
}

function spot() {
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

  stroke(255);
  textAlign(CENTER);
  rectMode(CENTER);
  textFont(font);
  fill(255);

  translate(0, -height / 4 + 30, 0);
  textSize(20);
  text("Choose which player you spotted:", 0, 0);
  translate(0, height / 4 - 30, 0);

  // Draw grid of choices - pixels are half-scale (I don't know why but I tested it)
  let perRow = Math.ceil(Math.sqrt(frozenGuests.length));
  let chunkX = width / 4 / perRow - 1;
  let chunkY = height / 3 / perRow - 1;

  textSize(40);
  translate(-width / 8 + chunkX / 2, -height / 6 + chunkY / 2, 0);
  for (let i = 0; i < frozenGuests.length; i++) {
    translate(i % perRow * chunkX, Math.floor(i / perRow) * chunkY, 0);
    let c = color(frozenGuests[i].color);
    if (spottingButtonHover === i) {
      c.setAlpha(220);
    }
    else {
      c.setAlpha(80);
    }
    fill(c);
    stroke(frozenGuests[i].color);
    rect(0, 0, chunkX * 0.9, chunkY * 0.9, chunkX * 0.1);
    fill(frozenGuests[i].color);
    text(frozenGuests[i].color.charAt(0).toUpperCase() + frozenGuests[i].color.slice(1), 0, 0);
    translate(i % perRow * -chunkX, Math.floor(i / perRow) * -chunkY, 0);
  }
  translate(width / 8 - chunkX / 2, height / 6 - chunkY / 2, 0);

  pop();
}

function mousePressed() {
  if (spotting && !paused) {
    let perRow = Math.ceil(Math.sqrt(frozenGuests.length));
    let chunkX = width / 4 / perRow - 1;
    let chunkY = height / 3 / perRow - 1;

    // Choosing the player
    if (mouseX >= width / 4 && mouseX < width * 3 / 4 && mouseY >= height / 6 && mouseY < height * 5 / 6) {
      let column = Math.floor((mouseX - (width / 4)) / (chunkX * 2));
      let row = Math.floor((mouseY - (height / 6)) / (chunkY * 2));
      let choice = row * perRow + column;

      if (choice < frozenGuests.length) {
        // Check if correct
        let frozenChoice = frozenGuests[choice];
        
        let goalPan = atan2(frozenMy.z - frozenChoice.z, frozenMy.x - frozenChoice.x);
        let goalTilt = atan2(frozenMy.y - frozenChoice.y, dist(frozenChoice.x, frozenChoice.z, frozenMy.x, frozenMy.z));

        let distance = dist(frozenChoice.x, frozenChoice.y, frozenChoice.z, frozenMy.x, frozenMy.y, frozenMy.z)
        let margin = map(Math.log(distance), 0, Math.log(RENDER_DISTANCE / 8), 120, 2, true);

        if (Math.abs(frozenMy.pan - goalPan) < margin && Math.abs(frozenMy.tilt - goalTilt) < margin) {
          if (shared.chat.length > 10) {
            shared.chat.pop();
          }
          shared.chat.splice(0, 0, { text: `FOUND ${frozenChoice.color.toUpperCase()}!`, color: frozenMy.color });
          
          // First arrow function I've ever written:
          let foundIndex = guests.findIndex(guest => guest.color === frozenChoice.color);
          guests[foundIndex].spectator = true;
          shared.announcement.text = `${frozenMy.color.toUpperCase()} FOUND ${frozenChoice.color.toUpperCase()}!`;
          shared.announcement.time = Date.now();
        }
        
        spotting = false;
        requestPointerLock();
      }
    }
  }
  else if (my.spectator && !paused) {
    
  }
}

function mouseMoved() {
  if (spotting && !paused) {
    let perRow = Math.ceil(Math.sqrt(frozenGuests.length));
    let chunkX = width / 4 / perRow - 1;
    let chunkY = height / 3 / perRow - 1;

    // Choosing the player
    if (mouseX >= width / 4 && mouseX < width * 3 / 4 && mouseY >= height / 6 && mouseY < height * 5 / 6) {
      let column = Math.floor((mouseX - (width / 4)) / (chunkX * 2));
      let row = Math.floor((mouseY - (height / 6)) / (chunkY * 2));
      let choice = row * perRow + column;

      spottingButtonHover = choice;
    }
    else {
      spottingButtonHover = -1;
    }
  }
  else if (my.spectator && !paused) {
    
  }
}

function updateCam() {
  cam.setPosition(my.x, my.y - PLAYER_SIZE, my.z);
  
  // Update perspective
  if (keyIsDown("c") && !chatting) {
    cam.perspective(15, width / height, 10, RENDER_DISTANCE * 2);
  }
  else {
    cam.perspective(my.fov, width / height, 10, RENDER_DISTANCE * 2);
  }

  if (!chatting) {
    // Rotate camera based on mouse movements
    cam.pan(-movedX / 4 * sensitivity);
    if (cam.centerY < 795 + my.y - PLAYER_SIZE && movedY > 0 || cam.centerY > -795 + my.y - PLAYER_SIZE && movedY < 0) {
      cam.tilt(movedY / 4 * sensitivity);
    }
  }

  // found this math here: https://editor.p5js.org/rjgilmour/sketches/DKDWmmvrm
  let pan = atan2(cam.eyeZ - cam.centerZ, cam.eyeX - cam.centerX);
  let tilt = atan2(cam.eyeY - cam.centerY, dist(cam.centerX, cam.centerZ, cam.eyeX, cam.eyeZ));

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

  my.pan = pan;
  my.tilt = tilt;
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
  textSize(15);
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
  if (keyIsDown("g") && !chatting && my.spectator) {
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
    if ((guest !== my || camMode !== 0) && !guest.spectator) { 
      push();
      fill(guest.color);
      
      // Body
      translate(guest.x, guest.y - PLAYER_SIZE / 2, guest.z);
      rotateY(-guest.pan + 180);
      cylinder(PLAYER_RADIUS, PLAYER_SIZE);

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
    if (point.type === "sphere") {
      sphere(point.sizeOb.radius);
    }
    else if (point.type === "cylinder") {
      cylinder(point.sizeOb.radius, point.sizeOb.height);
    }
    else if (point.type === "wall") {
      rotateY(-point.sizeOb.yaw);
      box(point.sizeOb.width, point.sizeOb.height, WALL_THICKNESS + PLAYER_RADIUS * 2);
    }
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
    translate(0, height / 6, 0);
    textSize(20);
    text("Chatting...", 0, 0);
    translate(0, -height / 6, 0);
    textAlign(LEFT);
    translate(-width / 6, height / 7.3, 0);
    textSize(15);
    let cursor = "";
    if (millis() % 800 < 400) {
      cursor = "|";
    }
    text(message + cursor, 0, 0);
    translate(-20, -7, 0);
    noStroke();
    fill(my.color);
    rectMode(CORNER);
    rect(0, 0, 16, 5);
    translate(20, 7, 0);
    translate(width / 6, -height / 7.3, 0);
  }

  translate(-width / 6, height / 7.3, 0);
  let shown = Math.min(3, shared.chat.length);
  if (chatting) {
    shown = shared.chat.length;
  }

  for (let i = 0; i < shown; i++) {
    translate(0, -18 * (i + 1), 0);
    fill(shared.chat[i].color);
    textAlign(RIGHT);
    text(shared.chat[i].color.charAt(0).toUpperCase() + shared.chat[i].color.slice(1) + ": ", 0, 0);
    textAlign(LEFT);
    fill(255);
    text(shared.chat[i].text, 0, 0);
    translate(0, 18 * (i + 1), 0);
  }
  translate(width / 6, -height / 7.3, 0);
}

function drawOnlineList() {
  translate(-width / 8, -height / 8, 0);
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
