"use strict";
// The Flaming Arrow camp scavenger hunt (from the FASR Scavenger Hunt Google Form).
// Stops are in route order. Question types: choice (pick one), multi (pick any), text (short answer), long (paragraph).
// Question ids are fixed: saved answers and the answer key refer to them, so change wording freely but don't reuse an id.
// When a question changes type, gets new options or reorders them, or asks something new, give it a new id (q5 became q5b)
// so old answers and key entries for the old version are left behind instead of scored against the wrong options.
// Exception: a pick-one question that becomes pick-any keeps its id when its options stay the same. Old single picks
// then count as a one-item pick (hunt.js converts them), so nobody loses an answer. q69b did this on Dec 25, 2026.
// Only pick-one and pick-any questions are scored. Written answers are collected for the hunt manager but never scored.
// Updated Dec 25, 2026 to match the form as it stood that day, with Amee's changes; later that day the training
// questions at the climbing tower, boating area and archery range became multiple choice (q15b, q24b, q63b).
module.exports = {
  id: "fasr",
  title: "Flaming Arrow Scavenger Hunt",
  intro: "This scavenger hunt introduces you to the camp, its facilities, and the training that lets units use different areas of camp. Answer from the clues at each stop, by asking staff, or by searching the council or national websites. Go in order or jump to different stops as you visit different areas of camp. In order, the route is about 1.85 miles.",
  stops: [
    {
      id: "start", title: "Before you go",
      text: "Check the digital map if you want to confirm where you are.",
      resources: [
        { label: "Digital camp map", url: "https://maps.app.goo.gl/R4G8J2N7b4jokeRN9" },
        { label: "Printable camp map", url: "https://tampabayscouting.org/wp-content/uploads/2026/08/2026-Camp-Map-Flaming-Arrow-Scout-reservation.pdf" },
        { label: "Council camp page", url: "https://tampabayscouting.org/camps/flaming-arrow-scout-reservation" },
        { label: "Council calendar", url: "https://tampabayscouting.org/calendar" },
      ],
      questions: [
        { id: "q2", type: "choice", q: "When Flaming Arrow Scout Reservation was founded in 1964, it was over 1,200 acres. What is the acreage of the camp today?", options: ["1,201 acres", "997 acres", "677 acres", "366 acres"] },
      ],
    },
    {
      id: "saunders", title: "Saunders Hall",
      text: "Start the scavenger hunt at Saunders Hall. This building is at the first intersection in camp, known as Four Corners. Saunders Hall is in the southeast quadrant.",
      note: { text: "There is emergency contact information at each building and pavilion around camp, and an Earth Networks weather station at Saunders Hall. Use the QR code around camp or this link to see when a lightning alert is over.", label: "Camp lightning countdown timers", url: "https://tampabayscouting.org/camps/camp-lightning-countdown-timers" },
      questions: [
        { id: "q4b", type: "choice", q: "What activities happen in or around Saunders Hall?", options: ["Check-in and Check-out", "Adult training classes", "Staff Offices", "Starting point for Scavenger Hunt", "Starting point for the Orienteering Course", "All of the Above"] },
        { id: "q5b", type: "choice", q: "On the fireplace mantel there are a few plaques and memorabilia. Scouts from what country visited in 2008?", options: ["England", "United Kingdom", "Ireland", "Scotland"] },
        { id: "q6", type: "choice", q: "If you hear the lightning alarm, how close is the lightning?", options: ["1 mile", "3 miles", "5 miles", "10 miles", "15 miles"] },
      ],
    },
    {
      id: "logcabin", title: "Log Cabin",
      text: "Head west to the Log Cabin, also known as the OA Lodge.",
      questions: [
        { id: "q9", type: "choice", q: "By the flag pole at the Log Cabin there are tiles placed by units over the years. When the original tiles were placed, many included time capsules under the tile. Based on the tiles, what year do you think FASR opened?", options: ["2002", "1973", "1965", "1986"] },
        { id: "q10b", type: "choice", q: "Who is the memorial for by the flag?", options: ["George W. Jenkins", "John R. Wright", "Maurice P. Paige", "Ruby Lee and William N. Saunders"] },
        { id: "q11b", type: "multi", q: "What games can you play by the Log Cabin?", options: ["Baseball", "Basketball", "Pickleball", "Volleyball", "Gaga ball", "Football", "Tennis"] },
      ],
    },
    {
      id: "climbing", title: "Climbing Tower",
      text: "Continue up the road past Jenkins Lodge to the climbing tower.",
      questions: [
        { id: "q13b", type: "choice", q: "The climbing area was originally constructed in 2001 and designed to instill what characteristic?", options: ["Courage", "Confidence", "Bravery", "Trust", "Resilience"] },
        { id: "q14", type: "choice", q: "How tall is the rappelling tower (in feet)?", options: ["30", "35", "40", "45"] },
        { id: "q15b", type: "choice", q: "If you want to help with climbing activities, what is the first training you need to attend?", options: ["Belay On", "Climb On Safely", "COPE and Climbing Foundation", "Climbing Level I"] },
        { id: "q16", type: "text", q: "When and where is the next training? Check the council calendar.", link: { label: "Council calendar", url: "https://tampabayscouting.org/calendar" } },
      ],
    },
    {
      id: "fishlake", title: "Fish Lake dock",
      text: "Scouts can fish off the dock anytime with a buddy.",
      questions: [
        { id: "q18", type: "choice", q: "What type of dock system was used to build the dock on Fish Lake?", options: ["Standing sectional dock", "Pile-driven or fixed stationary dock", "Wheel-in (roll-in) dock", "Crib dock", "Floating dock"] },
        { id: "q19", type: "choice", q: "What is the national training certification that prepares leaders and older youth to run fishing programs, teach angling skills, and serve as merit badge instructors across Cub Scouts, Scouts BSA, Sea Scouts, and Venturing?", options: ["Reel Fishing Adventures", "Certified Angler Instructor", "Casting Academy", "The Angler’s Edge"] },
        { id: "q20b", type: "choice", q: "There is fishing equipment that can be checked out. Guess where the poles are kept?", options: ["Ranger's House", "Pavilion by the climbing tower", "Shed by the boating area", "Jenkins Lodge"] },
      ],
    },
    {
      id: "boating", title: "Boating area on Swim Lake",
      text: "Paddle craft are fun any time of year. Find out what types of craft are available at camp.",
      questions: [
        { id: "q22", type: "choice", q: "What types of craft do you see?", options: ["Canoes", "Row Boats", "Kayaks", "Sailboats", "Paddleboard", "Motorboat", "All of the above"] },
        { id: "q23", type: "choice", q: "Are you allowed to fish on Swim Lake?", options: ["Yes", "No", "Maybe?"] },
        { id: "q24b", type: "choice", q: "To open the boating area for your unit, several trainings are required, and one or more adults can cover them. Which training is NOT required?", options: ["Safety Afloat", "Lifeguard Certification", "Paddle Craft Safety", "CPR/First Aid"] },
      ],
    },
    {
      id: "jenkins", title: "Jenkins Lodge",
      text: "Head up to the building by the Climbing Tower. Enter from the front porch by the rocking chairs and check out the photos in the foyer.",
      questions: [
        { id: "q26b", type: "choice", q: "The building is named after George W. Jenkins, who was the FASR Development Program Chairman in 1965. What locally famous artist painted the picture of Jenkins Lodge hanging in the foyer?", options: ["Robert Butler", "Thomas Brooke", "Blair Updike", "Robert Nelson"] },
        { id: "q27b", type: "choice", q: "Open your mapping app with the aerial view turned on. What is the shape of Jenkins Lodge?", options: ["Square", "Rectangle", "Arrow", "Pentagon"] },
        { id: "q28b", type: "choice", q: "Jenkins Lodge housed the original dining hall. What is on the north side of the building, where the kitchen was?", options: ["The kitchen", "A bathroom", "The Trading Post", "A porch"] },
        { id: "q29", type: "choice", q: "When you leave Jenkins Lodge and look toward the gaga ball pits, you'll see a red bridge to your left. It was stained red by students from Florida Southern College, who named it after the school mascot. What is the unofficial name of the bridge?", options: ["Panther", "Moccasin", "Manatee", "Bulls"] },
      ],
    },
    {
      id: "swimming", title: "Swimming area on Swim Lake",
      text: "Follow the boardwalk along the lake, pass behind Wood Hall, and continue until you reach Parade Field and the swimming area.",
      questions: [
        { id: "q31b", type: "choice", q: "There is a white board at the entrance to the swimming area. What is it called? (Hint: what does the board do?)", options: ["Rescue Board", "Buddy Board", "Communication Board", "Check-In Board"] },
        { id: "q32b", type: "choice", q: "What is the baseline training needed to supervise swimmers?", options: ["Lifeguard Certification", "Safe Swim Defense", "Aquatics Supervision", "First Aid & CPR"] },
        { id: "q33b", type: "choice", q: "At what age can you train as a lifeguard?", options: ["21", "18", "15", "16"] },
        { id: "q34", type: "multi", q: "What merit badges are typically offered at Swim Lake (swimming and boating area)?", options: ["Swimming", "Life Saving", "Fishing", "Kayaking", "Canoeing", "Sailing", "Motorboating", "Paddle boarding"] },
      ],
    },
    {
      id: "medlodge", title: "Med Lodge, Ecology and Lakeside",
      text: "From the swimming area, look up Parade Field and you'll see two buildings at the end of the field. On the left a trail leads to campsites (West and Seton). Continue up the field toward the two buildings. A third, larger building off to the left is a bathhouse if you need a break. Of the two buildings side by side, the one on the right is Lakeside (housing); the one on the left is Ecology and the Med Lodge.",
      questions: [
        { id: "q36", type: "choice", q: "Where in camp can you find an AED?", options: ["Med. Lodge", "Wood Hall", "Jenkins Lodge", "All of the above"] },
        { id: "q37b", type: "choice", q: "What is the minimum training required for the Camp Health Officer (CHO)?", options: ["EMT", "MD", "CPR/AED", "CPR/AED and First Aid for Professional Rescuers and Health Care Providers"] },
        { id: "q38", type: "choice", q: "403 acres of FASR are designated as the Ancient Islands Conservation Bank. What animal was this conservation area designed to protect?", options: ["Gopher tortoise", "Eastern indigo snake", "Scrub Jay", "Sand skink"] },
        { id: "q39b", type: "choice", q: "To the right of the Lakeside building there is a trail. What building does it lead to?", options: ["Med. Lodge", "COPE Course", "Wood Hall", "Swimming Area"] },
      ],
    },
    {
      id: "lowcope", title: "Low COPE",
      text: "Walk between the two buildings to the main road. Looking left, you'll see the post with directions to the campsites. Check out the sign, then turn right toward the Low COPE area.",
      questions: [
        { id: "q41b", type: "multi", q: "What campsite is listed on the campsite direction sign but not on the FASR map?", options: ["Beard", "Boyce", "Seton", "Goodman", "Stoler", "# 14", "Livingston"] },
        { id: "q42b", type: "choice", q: "Who is the COPE course named after?", options: ["Bob and Susan Freemon", "George Jenkins", "John G. Wood", "Richard \"Dick\" Cassano"] },
        { id: "q43b", type: "choice", q: "What does COPE stand for?", options: ["Construction, Occupancy, Protection, and Exposure", "Challenging Outdoor Personal Experience", "Committee on Professional Ethics", "Create Once, Publish Everywhere"] },
      ],
    },
    {
      id: "woodhall", title: "Wood Hall",
      text: "Once you pass the Low COPE area, you'll see a sign for Wood Hall on your right. Stop at Wood Hall for a bathroom and water break and to meet the kitchen staff. If you're going in order, you're halfway there.",
      questions: [
        { id: "q45b", type: "choice", q: "What bell does the dinner bell replicate?", options: ["World Peace Bell", "Big Ben (Great Bell of Westminster)", "Liberty Bell"] },
        { id: "q46", type: "choice", q: "What council was FASR part of when Wood Hall was built?", options: ["Greater Tampa Bay Area Council", "Gulf Ridge Council", "West Central Florida Council", "Central Florida Council"] },
        { id: "q47", type: "multi", q: "Find the Flaming Arrow Grace and practice it for mealtime. What is the grace for?", options: ["Food", "Fun", "Friendship", "Fire", "Family"] },
        { id: "q48b", type: "choice", q: "What training is needed to work on the kitchen staff?", options: ["Food Safety Training", "Food Handler Certification", "Food Service Manager", "Certified Food Protection Manager"] },
      ],
    },
    {
      id: "chapel", title: "Chapel",
      text: "Head out the front of Wood Hall and follow the sidewalk to the Chapel.",
      questions: [
        { id: "q50b", type: "choice", q: "The Chapel seating is given in memory of whom?", options: ["Lake Wales Breakfast Rotary Club", "Camp Rotary Foundation", "Lake Wales Rotary and Interact Club", "Pat Heacock"] },
        { id: "q51b", type: "choice", q: "In what year was the Chapel built?", options: ["2020", "1966", "2001", "1973"] },
      ],
    },
    {
      id: "councilring", title: "Handicraft and the Council Ring",
      text: "Continue along the sidewalk until you see the entrance to the Council Ring on your right.",
      questions: [
        { id: "q53", type: "multi", q: "What activities generally happen at the Council Ring?", options: ["Campfire activities", "Flag ceremonies", "Songs and skits", "Emergency gatherings", "Announcements, announcements, announcements!"] },
        { id: "q54", type: "choice", q: "How many metal benches or bleacher seats are in the Council Ring?", options: ["1", "2", "3", "4"] },
        { id: "q55", type: "choice", q: "The sidewalk makes an accessible route to the core of camp. What campsite does it connect to?", options: ["Blackfoot", "Lakeside", "Arapaho", "Wood Hall"] },
        { id: "q56b", type: "choice", q: "Go back to the white block building: the Handicraft Pavilion. Walk around the buildings; there is a QR code on the back corner. What does the QR code link to?", options: ["Scavenger Hunt", "Geocache", "iOrienteering Course", "A Survey"] },
      ],
    },
    {
      id: "staffcity", title: "Staff City",
      text: "From the back of the Handicraft Pavilion, take the trail that leads back to the main road.",
      questions: [
        { id: "q58b", type: "choice", q: "When you reach the road you're looking directly at Staff City, one of the areas that is off-limits to campers. What other areas are off-limits without express permission or a reservation by a qualified person?", options: ["Grumpy Old Men (GOM) Housing", "Ranger's House", "Maintenance and Equipment Areas", "COPE and Climbing", "Archery, Rifle, and Shotgun Ranges", "Boating and Swimming Waterfront Areas", "All of the above"] },
      ],
    },
    {
      id: "ranges", title: "Ranges and target area",
      text: "On the main road, turn left (east) toward the Shooting Sports sign. Then turn right onto the mulched road.",
      questions: [
        { id: "q60b", type: "choice", q: "High COPE is on the left with a pavilion on the right. What does CHECK stand for?", options: ["Comprehensive Health Education Center for Kids", "Clothing, Harnesses/Helmets, Environment, Connections, Knots", "Carabiners, Harness, End of rope, Communication, Knots", "Commands, Helmet, Equipment, Clear, Knots"] },
        { id: "q61b", type: "choice", q: "Continue down the road past the Shotgun Range and turn left toward the Rifle Range. At the fence to the Rifle Range you'll see a red building on the right. Who is the rifle range dedicated to and courtesy of?", options: ["George W. Jenkins", "Richard \"Dick\" Cassano", "Maurice P. Paige", "John G. Wood"] },
        { id: "q62b", type: "choice", q: "Who is in charge on the range \"AT ALL TIMES\"?", options: ["Rangemaster", "Range Officer", "Anyone in a yellow staff shirt", "My Scoutmaster"] },
        { id: "q63b", type: "choice", q: "Follow the path to the right to the archery range. How many years is a USA Archery Level 1 Instructor certification good for before it needs renewing?", options: ["1 year", "2 years", "3 years", "4 years"] },
        { id: "q64", type: "choice", q: "Turning away from the archery range, head back down the long road toward High COPE. At the first intersection, how many port-a-potties do you see?", options: ["1", "2", "3", "5"] },
      ],
    },
    {
      id: "overflow", title: "FASR overflow parking",
      text: "Turn left at the port-a-potties, then enjoy the quiet scrub habitat.",
      questions: [
        { id: "q66b", type: "choice", q: "When you reach the entrance road, what point of the Scout Law is at the intersection?", options: ["Trustworthy", "Brave", "Clean", "Helpful", "Reverent"] },
        { id: "q67b", type: "choice", q: "Look around for a troop service project. What is it?", options: ["A bench", "A bee box", "A book box", "A bat box"] },
        { id: "q68b", type: "choice", q: "What is at these coordinates? Copy and paste them into a map app: N 27° 54.271’ W 81° 26.997’", options: ["A bench", "A Geocache", "An iOrienteering station", "A water fountain"] },
        { id: "q69b", type: "multi", q: "If you needed an emergency evacuation from FASR, where could a helicopter land to pick you up?", options: ["Overflow parking", "Jenkins Field", "Parade Field", "Hopi", "Council Ring"] },
        { id: "q70b", type: "choice", q: "What major event in 2004 cleared the trees in the overflow parking area and many other areas around camp?", options: ["Hurricane Charley", "Hurricane Donna", "Hurricane Irma", "Hurricane Ian"] },
      ],
    },
    {
      id: "fourcorners", title: "End at Four Corners",
      text: "Head back to Four Corners. This intersection divides Flaming Arrow into two camps, which is why it's a reservation. Camp Jenkins (Cub side), to the south, has campsites named after North American tribes, in alphabetical order starting with Arapaho. Camp Hampton (Troop side), to the north, has campsites named after important figures in Scouting.",
      questions: [
        { id: "q72b", type: "choice", q: "Which Camp Hampton campsite is named for a local Eagle Scout, with a memorial scholarship in his name for students from Winter Haven?", options: ["Baden Powell", "Seton", "Beard", "Livingston", "Tad Stoler"] },
        { id: "q73", type: "text", q: "What campsite are you staying in for your visit?", unscored: true },
        { id: "q74", type: "text", q: "What is your favorite campsite?", unscored: true },
      ],
    },
    {
      id: "bonus", title: "Bonus points!",
      text: "Just talk to staff and find some directors.",
      questions: [
        { id: "q76", type: "text", q: "Ask an adult staff member about Wood Badge. Find out their critter and Wood Badge patrol yell. What was their critter?" },
        { id: "q77", type: "text", q: "When and where is the next NYLT course taking place? Check the council calendar.", link: { label: "Council calendar", url: "https://tampabayscouting.org/calendar" } },
        { id: "q78", type: "choice", q: "Do you love Flaming Arrow Scout Reservation and want to become a campmaster? Visit the GTBAC website for more details.", options: ["Yes", "No", "Maybe"], unscored: true, link: { label: "Campmaster Corps", url: "https://tampabayscouting.org/camps/campmaster-corps#campmaster-contact" } },
      ],
    },
  ],
};
