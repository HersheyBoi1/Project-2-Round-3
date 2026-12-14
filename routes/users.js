var express = require('express');
var router = express.Router();
const { connectToDB } = require('../models/db');
const crypto = require("crypto");

async function getUserModel() {
  if (!global.getUserModel) {
    const models = await connectToDB();
    global.UserModel = models.User;
    global.CommitmentModel = models.Commitment;
  }
  return global.UserModel
}

router.post("/signup/submit", async (req, res) => {
  try {
    const User = await getUserModel();
    console.log(req.body); //user's info
    const { name, email, password } = req.body;
    
    //Unique for every user
    const salt = crypto.randomBytes(11).toString("hex"); 
    const keyLength = 11; // Length of the derived password (should be longer)
    let cryptoPassword = crypto.scryptSync(password, salt, keyLength).toString("hex");

    // Create a new document
    let newUser = new User( {
      name: name,
      email: email,
      password: cryptoPassword,
      salt: salt
    } );

    await newUser.save();
    res.redirect("/signin");
  } 
  catch(e) {
    console.error(e);
    // Check if error is a duplicate email error message sent by Mongoose
    if (e.code === 11000) {
      res.redirect("/signup?error=Email already exists");
    }
    else {
      res.redirect("/signup");
    }
  }

});

router.post("/signin/submit", async (req, res) => {
  try {
    const User = await getUserModel(); 
    const { email, password } = req.body;
    
    // Find user by email
    let dbUser = await User.findOne({email: email}); 
    
    if(!dbUser) {  
      res.redirect("/signin");
      return;
    } 

    const keyLength = 11;
    const salt = dbUser.salt; 
    let cryptoPassword = crypto.scryptSync(password, salt, keyLength);
    
    // Hash and compare with stored password
    if(cryptoPassword.toString("hex") === dbUser.password) {
      global.currentUserID = dbUser._id.toString();
      res.redirect("/calendar");
    } else {
      res.redirect("/signin");
    }
  } catch(e) {
    console.error("Sign in error:", e);
  }
});


module.exports = router;
