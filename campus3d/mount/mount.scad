// Three-phone scan mount for the 3D campus capture (plan task T7).
//
// Three bare iPhones (no cases) stand in portrait on one hub, facing left, forward and right,
// with their cameras tilted up. Each phone stands on a shelf and is held by two jaws that grip
// its edges 78 mm above the shelf: the band that is clear of buttons on all three phones
// (phones.md, section 3). A monopod or handle screws into the hub from below (1/4"-20).
//
// Render one part to STL:
//   openscad -D 'part="tower"' -o tower.stl mount.scad
// Parts: "assembly" (preview with the phones), "hub", "tower", "slider", "liner".
// Every part except the assembly comes out in its print orientation.
//
// Units are mm. Numbers about the phones come from Apple's dimensional drawings (phones.md).

part = "assembly"; // [assembly, hub, tower, slider, liner]

/* [Layout] */
// Where each phone faces, in degrees; 0 is straight ahead. The 1x camera sees 56.8 degrees
// across in portrait, so +-60 leaves a 3.2 degree gap between neighbouring views.
yaws = [-60, 0, 60];
// How far above horizontal the cameras aim
tilt = 10;
// Hub axis to each phone's screen, measured at the shelf
r_phone = 105;

/* [Phone fit] */
// Deepest bare phone: the 18 Pro Max
phone_d = 8.75;
// The fixed jaw is set for this width; the slider takes up the rest
phone_w_nom = 78;
// Narrowest phone the slider can close on
w_min = 75;
// How far the slider moves
travel = 6;
// Jaw centre above the shelf: 81.9-85.4 mm below each phone's top edge
jaw_c = 78;
// Jaw height; the 18 Pro Max's clear band is 68.2-99.3 mm below its top edge
jaw_h = 20;
// TPU or rubber liner inside each jaw
liner = 1.5;
// How far the lips reach over the front edge; Apple allows 1.0 before the glass
lip = 0.8;
lip_t = 2;
wall = 4;
// Gap behind the phone's back for a felt pad
pad = 0.5;

/* [Structure] */
spine_w = 30;
// Thickness of the spine and the jaw bar
plate_t = 8;
slider_t = 4;
slider_len = 24;
shelf_t = 5;
shelf_w = 50;
foot_w = 36;
foot_t = 10;
// Radius of each hub seat, halfway between its two bolts
r_seat = 55;
bolt_gap = 16;
hub_r = 75;
hub_t = 12;
// Slot under each phone for a USB-C cable
usb_w = 18;

/* [Hardware] */
// Hole for an M4 heat-set insert
insert_d = 5.6;
insert_h = 6;
m4_clear = 4.5;
m4_head_d = 8.5;
m4_head_h = 4.2;
// 1/4"-20 hex nut (7/16" across flats) with clearance
nut_af = 11.4;
nut_h = 5.8;
tripod_clear = 6.8;
// Printer bed, for the size check in the console
bed = [220, 220];

/* [Hidden] */
$fn = 48;
eps = 0.01;
// name, height, width, depth (mm), from Apple's drawings
phones = [
  ["iPhone 14 Pro Max", 160.71, 77.58, 7.85],
  ["iPhone 15 Pro Max", 159.86, 76.73, 8.25],
  ["iPhone 18 Pro Max", 163.43, 77.98, 8.75]
];

// The phone frame: x across the phone, y up from the shelf, z out of the back (the cameras'
// direction). The phone's back is at z = 0 and its left edge, against the fixed jaw, at
// x = -phone_w_nom / 2.
x_fix = phone_w_nom / 2 + liner;          // inner face of the fixed jaw, at x = -x_fix
z_front = -(phone_d + liner);              // inner face of the lips
z_back = pad;                              // inner face of the spine and the jaw bar
z_out = pad + plate_t;                     // their outer face
jaw_lo = jaw_c - jaw_h / 2;
jaw_hi = jaw_c + jaw_h / 2;
xs_min = w_min - phone_w_nom / 2 + liner;  // slider's inner face, closed on the narrowest phone
bar_end = xs_min - 0.5;
x_ins = xs_min - 10;                       // where the slider's locking screws enter the bar
ins_dy = 5;                                // the two screws sit at jaw_c +- ins_dy

// Placing the phone frame in the world (z up, phone facing +x, before its yaw): the screen
// meets the shelf at radius r_phone, and the shelf's lowest corner sinks 1 mm into the foot.
s = sin(tilt);
c = cos(tilt);
tx = r_phone + phone_d * c;
tz = foot_t - 1 - ((z_front - lip_t) * s - shelf_t * c);
M = [[0, -s, c, tx], [1, 0, 0, 0], [0, c, s, tz], [0, 0, 0, 1]];
M_inv = [[0, 1, 0, 0], [-s, 0, c, s * tx - c * tz], [c, 0, s, -c * tx - s * tz], [0, 0, 0, 1]];
foot_x0 = r_seat - bolt_gap / 2 - 8;
foot_x1 = tx + z_out * c + shelf_t * s;

// Where the slider closes on a phone of width w
function slider_x(w) = w - phone_w_nom / 2 + liner;

module in_world() multmatrix(M) children();

// ---- Tower: shelf, spine, jaw bar, fixed jaw, and a foot that bolts to the hub

module tower_frame() {
  // spine up the phone's back
  translate([-spine_w / 2, -shelf_t, z_back]) cube([spine_w, jaw_hi + shelf_t, plate_t]);
  // jaw bar behind the phone, from the fixed jaw to just short of the slider
  translate([-x_fix - wall, jaw_lo, z_back]) cube([x_fix + wall + bar_end, jaw_h, plate_t]);
  // fixed jaw: its wall beside the phone's edge, and its lip over the front
  translate([-x_fix - wall, jaw_lo, z_front - lip_t])
    cube([wall, jaw_h, z_out - (z_front - lip_t)]);
  translate([-x_fix - wall, jaw_lo, z_front - lip_t]) cube([wall + liner + lip, jaw_h, lip_t]);
}

module shelf_frame() {
  translate([-shelf_w / 2, -shelf_t, z_front - lip_t])
    cube([shelf_w, shelf_t, z_out - (z_front - lip_t)]);
}

module tower() {
  difference() {
    union() {
      in_world() tower_frame();
      // the foot, and a solid wedge up to the tilted shelf
      hull() {
        translate([foot_x0, -foot_w / 2, 0]) cube([foot_x1 - foot_x0, foot_w, foot_t]);
        in_world() shelf_frame();
      }
    }
    // inserts for the slider's locking screws (blind, so a screw can't reach the phone)
    in_world() for (dy = [-ins_dy, ins_dy])
      translate([x_ins, jaw_c + dy, z_out - insert_h]) cylinder(d = insert_d, h = insert_h + eps);
    // USB-C slot under the phone's port, down through the shelf and the foot
    in_world() translate([-usb_w / 2, -80, -phone_d - 2]) cube([usb_w, 80 + eps, phone_d + 2.4]);
    // bolts to the hub, with counterbores for their heads
    for (x = [r_seat - bolt_gap / 2, r_seat + bolt_gap / 2]) {
      translate([x, 0, -eps]) cylinder(d = m4_clear, h = foot_t + 2 * eps);
      translate([x, 0, foot_t - m4_head_h]) cylinder(d = m4_head_d, h = 30);
    }
    // two slots for cable ties, either side of the foot's centre line
    for (y = [-1, 1]) translate([foot_x0 + 30, y * (foot_w / 2 - 5) - 1.5, -eps]) cube([5, 3, foot_t + 2 * eps]);
  }
}

// ---- Slider: the second jaw, which slides along the bar and locks with two M4 screws

module slider_frame(xs) {
  difference() {
    union() {
      translate([xs - slider_len, jaw_lo, z_out]) cube([slider_len + wall, jaw_h, slider_t]);
      translate([xs, jaw_lo, z_front - lip_t])
        cube([wall, jaw_h, z_out + slider_t - (z_front - lip_t)]);
      translate([xs - liner - lip, jaw_lo, z_front - lip_t]) cube([wall + liner + lip, jaw_h, lip_t]);
    }
    for (dy = [-ins_dy, ins_dy])
      hull() for (x = [x_ins - xs_min - travel, x_ins - xs_min])
        translate([xs + x, jaw_c + dy, z_out - eps]) cylinder(d = m4_clear, h = slider_t + 2 * eps);
  }
}

// ---- Hub: three seats with M4 inserts, and a captive 1/4"-20 nut for a monopod or handle

module hub() {
  difference() {
    translate([0, 0, -hub_t]) cylinder(r = hub_r, h = hub_t, $fn = 120);
    for (yaw = yaws, x = [r_seat - bolt_gap / 2, r_seat + bolt_gap / 2])
      rotate([0, 0, yaw]) translate([x, 0, -insert_h]) cylinder(d = insert_d, h = insert_h + eps);
    // the nut slides in from the back, 2 mm above the bottom, so a short tripod screw reaches it
    hull() for (x = [0, -hub_r - 1])
      translate([x, 0, -hub_t + 2]) cylinder(d = nut_af / cos(30), h = nut_h, $fn = 6);
    translate([0, 0, -hub_t - eps]) cylinder(d = tripod_clear, h = hub_t);
    // lanyard hole
    translate([-hub_r + 9, 25, -hub_t - eps]) cylinder(d = 5, h = hub_t + 2 * eps);
  }
}

// ---- Liner: a TPU strip for the inside of each jaw (print 6, or use rubber tape instead)

module liner_strip() cube([jaw_h, phone_d + 2, liner]);

// ---- Preview of a phone, for the assembly only

module phone_ghost(p) {
  H = p[1];
  W = p[2];
  D = p[3];
  r = 12;
  x0 = -phone_w_nom / 2;
  color("DimGray", 0.5) translate([x0, 0, -D])
    hull() for (x = [r, W - r], y = [r, H - r]) translate([x, y, 0]) cylinder(r = r, h = D);
  // camera plateau and main lens (rough; see phones.md for exact positions)
  color("Black", 0.6) translate([x0 + W - 45, H - 46, 0]) cube([43, 44, 2.5]);
  color("SteelBlue") translate([x0 + W - 14.3, H - 33.5, 0]) cylinder(d = 16, h = 4.9);
}

module assembly() {
  color("Silver") hub();
  for (i = [0 : len(yaws) - 1]) rotate([0, 0, yaws[i]]) {
    color("Orange") tower();
    in_world() {
      color("Gold") slider_frame(slider_x(phones[i][2]));
      phone_ghost(phones[i]);
    }
  }
}

// ---- Output

for (p = phones) {
  open = slider_x(p[2]) - xs_min;
  assert(open >= 0 && open <= travel, str(p[0], " is outside the slider's travel"));
  echo(str(p[0], ": slider closes ", open, " mm from its innermost position; jaws ",
           p[1] - jaw_hi, "-", p[1] - jaw_lo, " mm below the top edge"));
}
echo(str("Phone tops at radius ", r_phone - 163.43 * s, " mm; half-width allowed before neighbours touch: ",
         (r_phone - 163.43 * s) * tan(abs(yaws[1] - yaws[0]) / 2), " mm (phones are 39)"));

if (part == "assembly") assembly();
else if (part == "hub") translate([0, 0, hub_t]) hub();
// the tower prints on the outer face of its spine, with the foot standing up
else if (part == "tower") translate([0, 0, z_out]) rotate([180, 0, 0]) multmatrix(M_inv) tower();
// the slider prints on its outer face
else if (part == "slider")
  translate([0, 0, z_out + slider_t]) rotate([180, 0, 0]) slider_frame(xs_min);
else if (part == "liner") liner_strip();
