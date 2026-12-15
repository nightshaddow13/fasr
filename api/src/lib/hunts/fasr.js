"use strict";
// The Flaming Arrow camp scavenger hunt (from the FASR Scavenger Hunt Google Form).
// Stops are in route order. Question types: choice (pick one), multi (pick any), text (short answer), long (paragraph).
// Question ids are fixed: saved answers and the answer key refer to them, so change wording freely but don't reuse an id.
module.exports = {
  id: "fasr",
  title: "Flaming Arrow Scavenger Hunt",
  intro: "This scavenger hunt introduces you to the camp, its facilities, and the training that lets units use different areas of camp. Answer from the clues at each stop, by asking staff, or by searching the council or national websites. Go in order or jump to different stops as you visit different areas of camp. In order, the route is about 1.85 miles.",
  links: [
    { label: "Digital camp map", url: "https://maps.app.goo.gl/R4G8J2N7b4jokeRN9" },
    { label: "Printable camp map", url: "https://tampabayscouting.org/wp-content/uploads/2026/08/2026-Camp-Map-Flaming-Arrow-Scout-reservation.pdf" },
    { label: "Council camp page", url: "https://tampabayscouting.org/camps/flaming-arrow-scout-reservation" },
  ],
  stops: [
    {
      id: "start", title: "Before you go",
      text: "Check the digital map if you want to confirm where you are.",
      questions: [
        { id: "q2", type: "choice", q: "When Flaming Arrow Scout Reservation was founded in 1964, it was over 1,200 acres. What is the acreage of the camp today?", options: ["1,201 acres", "997 acres", "677 acres", "366 acres"] },
      ],
    },
    {
      id: "saunders", title: "Saunders Hall",
      text: "Start the scavenger hunt at Saunders Hall. This building is at the first intersection in camp, known as Four Corners. Saunders Hall is in the southeast quadrant.",
      note: { text: "There is emergency contact information at each building and pavilion around camp, and an Earth Networks weather station at Saunders Hall. Use the QR code around camp or this link to see when a lightning alert is over.", label: "Lightning alert timer", url: "https://oas.earthnetworks.com/widget/ResOASWidget.html?widgetId=918b77c3-66fe-45ac-9455-5cd7794d6669" },
      questions: [
        { id: "q4", type: "multi", q: "What activities happen in or around Saunders Hall?", options: ["Check-in and Check-out", "Adult training classes", "Staff Offices", "Starting point for Scavenger Hunt", "Starting point for the Orienteering Course", "All of the Above"] },
        { id: "q5", type: "text", q: "On the fireplace mantel there are a few plaques and memorabilia. Scouts from what country visited in 2008?" },
        { id: "q6", type: "choice", q: "If you hear the lightning alarm, how close is the lightning?", options: ["1 mile", "3 miles", "5 miles", "10 miles", "15 miles"] },
      ],
    },
    {
      id: "logcabin", title: "Log Cabin",
      text: "Head west to the Log Cabin, also known as the OA Lodge.",
      questions: [
        { id: "q9", type: "choice", q: "By the flag pole at the Log Cabin there are tiles placed by units over the years. When the original tiles were placed, many included time capsules under the tile. Based on the tiles, when do you think FASR opened for its first summer camp?", options: ["2002", "1973", "1965", "1986"] },
        { id: "q10", type: "text", q: "Who is the memorial for?" },
        { id: "q11", type: "long", q: "What games can you play by the Log Cabin?" },
      ],
    },
    {
      id: "climbing", title: "Climbing Tower",
      text: "Continue up the road past Jenkins Hall to the climbing tower.",
      questions: [
        { id: "q13", type: "text", q: "The climbing area was originally constructed in 2001 and designed to instill what emotion?" },
        { id: "q14", type: "choice", q: "How tall is the rappelling tower (in feet)?", options: ["30", "35", "40", "45"] },
        { id: "q15", type: "text", q: "What does it take to become level 1 climbing trained?" },
        { id: "q16", type: "text", q: "When and where is the next training?" },
      ],
    },
    {
      id: "fishlake", title: "Fish Lake dock",
      text: "Scouts can fish off the dock, and when merit badge activities are underway you'll find them at the pavilion beside the climbing tower.",
      questions: [
        { id: "q18", type: "choice", q: "What type of dock system was used to build the dock on Fish Lake?", options: ["Standing sectional dock", "Pile-driven or fixed stationary dock", "Wheel-in (roll-in) dock", "Crib dock", "Floating dock"] },
        { id: "q19", type: "choice", q: "What is the national training certification that prepares leaders and older youth to run fishing programs, teach angling skills, and serve as merit badge instructors across Cub Scouts, Scouts BSA, Sea Scouts, and Venturing?", options: ["Reel Fishing Adventures", "Certified Angler Instructor", "Casting Academy", "The Angler’s Edge"] },
        { id: "q20", type: "text", q: "There is fishing equipment that can be checked out. Guess where the poles are kept?" },
      ],
    },
    {
      id: "boating", title: "Boating area on Swim Lake",
      text: "Paddle craft are fun any time of year. Find out what types of craft are available at camp.",
      questions: [
        { id: "q22", type: "choice", q: "What types of craft do you see?", options: ["Canoes", "Row Boats", "Kayaks", "Sailboats", "Paddleboard", "Motorboat", "All of the above"] },
        { id: "q23", type: "choice", q: "Are you allowed to fish on Swim Lake?", options: ["Yes", "No", "Maybe?"] },
        { id: "q24", type: "text", q: "What training is required to open the boating area for your unit?" },
      ],
    },
    {
      id: "jenkins", title: "Jenkins Lodge",
      text: "Head up to the building by the Climbing Tower. Enter from the front porch by the rocking chairs and check out the photos in the foyer.",
      questions: [
        { id: "q26", type: "text", q: "The building is named after George W. Jenkins, who was the FASR Development Program Chairman in 1965. What locally famous artist painted the picture of Jenkins Lodge hanging in the Lodge?" },
        { id: "q27", type: "text", q: "Open your mapping app with the aerial view turned on. What is the shape of Jenkins Lodge?" },
        { id: "q28", type: "text", q: "Jenkins Lodge housed the original dining hall. What is on the north side of the building, where the kitchen was?" },
        { id: "q29", type: "choice", q: "When you leave Jenkins Lodge and look toward the gaga ball pits, you'll see a red boardwalk to your left. It was built by students from Florida Southern College, who named it after the school mascot. What is the unofficial name of the boardwalk?", options: ["Panther", "Moccasin", "Manatee", "Bulls"] },
      ],
    },
    {
      id: "swimming", title: "Swimming area on Swim Lake",
      text: "Follow the boardwalk along the lake, pass behind Wood Hall, and continue until you reach Parade Field and the swimming area.",
      questions: [
        { id: "q31", type: "text", q: "There is a white board at the entrance to the swimming area. What is the function of this board?" },
        { id: "q32", type: "text", q: "What training is needed to supervise swimmers?" },
        { id: "q33", type: "choice", q: "At what age can you get this training?", options: ["21", "18", "16", "13"] },
        { id: "q34", type: "multi", q: "What merit badges are typically offered at Swim Lake (swimming and boating area)?", options: ["Swimming", "Life Saving", "Fishing", "Kayaking", "Canoeing", "Sailing", "Motorboating", "Paddle boarding"] },
      ],
    },
    {
      id: "medlodge", title: "Med Lodge, Ecology and Lakeside",
      text: "From the swimming area, look up Parade Field and you'll see two buildings at the end of the field. On the left a trail leads to campsites (West and Seton). Continue up the field toward the two buildings. A third, larger building off to the left is a boathouse if you need a break. Of the two buildings side by side, the one on the right is Lakeside (housing); the one on the left is Ecology and the Med Lodge.",
      questions: [
        { id: "q36", type: "choice", q: "Where in camp can you find an AED?", options: ["Med. Lodge", "Wood Hall", "Jenkins Lodge", "All of the above"] },
        { id: "q37", type: "text", q: "What training is required for the Camp Health Officer (CHO)?" },
        { id: "q38", type: "choice", q: "403 acres of FASR are designated as the Ancient Islands Conservation Bank. What animal was this conservation area designed to protect?", options: ["Gopher tortoise", "Eastern indigo snake", "Scrub Jay", "Sand skink"] },
        { id: "q39", type: "text", q: "To the right of the Lakeside building there is a trail. What building does it lead to?" },
      ],
    },
    {
      id: "lowcope", title: "Low COPE",
      text: "Walk between the two buildings to the main road. Looking left, you'll see the post with directions to the campsites. Check out the sign, then turn right toward the Low COPE area.",
      questions: [
        { id: "q41", type: "choice", q: "What campsite is listed on the campsite direction sign but not on the FASR map?", options: ["Beard", "Boyce", "Seton", "Goodman", "Stoler", "# 14", "Livingston"] },
        { id: "q42", type: "text", q: "Who is the COPE course named after?" },
        { id: "q43", type: "text", q: "What does COPE stand for?" },
      ],
    },
    {
      id: "woodhall", title: "Wood Hall",
      text: "Once you pass the Low COPE area, you'll see a sign for Wood Hall on your right. Stop at Wood Hall for a bathroom and water break and to meet the kitchen staff. If you're going in order, you're halfway there.",
      questions: [
        { id: "q45", type: "text", q: "What bell does the dinner bell replicate?" },
        { id: "q46", type: "choice", q: "What council was FASR part of when Wood Hall was built?", options: ["Greater Tampa Bay Area Council", "Gulf Ridge Council", "West Central Florida Council", "Central Florida Council"] },
        { id: "q47", type: "multi", q: "Find the Flaming Arrow Grace and practice it for mealtime. What is the grace for?", options: ["Food", "Fun", "Friendship", "Fire", "Family"] },
        { id: "q48", type: "text", q: "What training is needed to lead the kitchen staff?" },
      ],
    },
    {
      id: "chapel", title: "Chapel",
      text: "Head out the front of Wood Hall and follow the sidewalk to the Chapel.",
      questions: [
        { id: "q50", type: "text", q: "The Chapel seating is given in memory of whom?" },
        { id: "q51", type: "text", q: "Who donated their time to refurbish the Chapel, and in what year?" },
      ],
    },
    {
      id: "councilring", title: "Handicraft and the Council Ring",
      text: "Continue along the sidewalk until you see the entrance to the Council Ring on your right.",
      questions: [
        { id: "q53", type: "multi", q: "What activities generally happen at the Council Ring?", options: ["Campfire activities", "Flag ceremonies", "Songs and skits", "Emergency gatherings", "Announcements, announcements, announcements!"] },
        { id: "q54", type: "choice", q: "How many metal benches or bleacher seats are in the Council Ring?", options: ["1", "2", "3", "4"] },
        { id: "q55", type: "choice", q: "The sidewalk makes an accessible route to the core of camp. What campsite does it connect to?", options: ["Blackfoot", "Lakeside", "Arapaho", "Wood Hall"] },
        { id: "q56", type: "text", q: "Go back to the white block building: the Handicraft Pavilion. Walk around the buildings; there is a QR code on the back corner. What does the QR code link to?" },
      ],
    },
    {
      id: "staffcity", title: "Staff City",
      text: "From the back of the Handicraft Pavilion, take the trail that leads back to the main road.",
      questions: [
        { id: "q58", type: "multi", q: "When you reach the road you're looking directly at Staff City, one of the areas that is off-limits to campers. What other areas are off-limits without express permission or a reservation by a qualified person?", options: ["Grumpy Old Men (GOM) Housing", "Ranger's House", "Maintenance and Equipment Areas", "COPE and Climbing", "Archery, Rifle, and Shotgun Ranges", "Boating and Swimming Waterfront Areas"] },
      ],
    },
    {
      id: "ranges", title: "Ranges and target area",
      text: "On the main road, turn left (east) toward the Shooting Sports sign.",
      questions: [
        { id: "q60", type: "text", q: "High COPE is on the left with a pavilion on the right. What does CHECK stand for?" },
        { id: "q61", type: "text", q: "Continue down the road past the Shotgun Range and turn left toward the Rifle Range. At the fence to the Rifle Range you'll see a red building on the right. Who is the rifle range dedicated to, and courtesy of?" },
        { id: "q62", type: "text", q: "Who is in charge \"AT ALL TIMES\"?" },
        { id: "q63", type: "text", q: "Follow the path to the right to the archery range. What training is required for an archery instructor?" },
        { id: "q64", type: "choice", q: "Turning away from the archery range, head back down the long road toward High COPE. At the first intersection, how many port-a-potties do you see?", options: ["1", "2", "3", "5"] },
      ],
    },
    {
      id: "overflow", title: "FASR overflow parking",
      text: "Turn left at the port-a-potties, then enjoy the quiet scrub habitat.",
      questions: [
        { id: "q66", type: "choice", q: "When you reach the entrance road, what point of the Scout Law is at the intersection?", options: ["Trustworthy", "Clean", "Brave", "Helpful", "Reverent"] },
        { id: "q67", type: "text", q: "Look around for a troop service project. What troop built this bee habitat?" },
        { id: "q68", type: "text", q: "What is at these coordinates? Copy and paste them into a map app: N 27° 54.271’ W 81° 26.997’" },
        { id: "q69", type: "text", q: "If you needed an emergency evacuation from FASR, what emergency vehicle could land in the overflow parking or on Parade Field?" },
        { id: "q70", type: "text", q: "What major event in 2004 cleared the trees in the overflow parking area and many other areas around camp?" },
      ],
    },
    {
      id: "fourcorners", title: "End at Four Corners",
      text: "Head back to Four Corners. This intersection divides Flaming Arrow into two camps, which is why it's a reservation. Camp Jenkins (Cub side), to the south, has campsites named after North American tribes, in alphabetical order starting with Arapaho. Camp Hampton (Troop side), to the north, has campsites named after important figures in Scouting.",
      questions: [
        { id: "q72", type: "choice", q: "Which Camp Hampton campsite is named for a local Eagle Scout, with a memorial scholarship in his name for students from Winter Haven?", options: ["Baden Powell", "Seton", "Beard", "West", "Livingston", "Tad Stoler"] },
        { id: "q73", type: "text", q: "What campsite are you staying in for your visit?", unscored: true },
        { id: "q74", type: "text", q: "What is your favorite campsite?", unscored: true },
      ],
    },
    {
      id: "bonus", title: "Bonus points!",
      text: "Just talk to staff and find some directors.",
      questions: [
        { id: "q76", type: "text", q: "Ask staff about Wood Badge. Find out their critter and Wood Badge patrol yell. What was their critter?" },
        { id: "q77", type: "text", q: "When and where is the NYLT course taking place?" },
        { id: "q78", type: "choice", q: "Do you love Flaming Arrow Scout Reservation and want to become a campmaster? Visit the GTBAC website for more details.", options: ["Yes", "No", "Maybe"], unscored: true },
      ],
    },
  ],
};
