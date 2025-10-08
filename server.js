const express = require("express");
const path = require("path");
const session = require("express-session");
const app = express();
const sqlite3 = require("sqlite3").verbose();

const db = new sqlite3.Database("database.db", (err) => {
  if (err) {
    console.error("Error connecting to DB:", err.message);
  } else {
    console.log("✅ DB is ready!");
    initDatabase();
  }
});

const PORT = 3000;

function initDatabase() {
  db.run(
    `CREATE TABLE IF NOT EXISTS docs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    creator TEXT,
    title TEXT, 
    text TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
    (err) => {
      if (err) {
        console.error("Error creating table:", err);
      } else {
        console.log("✅ Database table ready!");
      }
    }
  );
  db.run(
    `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT, 
    username TEXT,
    password TEXT
  )`,
    (err) => {
      if (err) {
        console.error("Error creating table:", err);
      } else {
        console.log("✅ Database table ready!");
      }
    }
  );
}

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static("public"));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(
  session({
    secret: "secret_key",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: false,
      maxAge: 3600000,
    },
  })
);

function checkAuth(req, res, next) {
  console.log("Session data:", req.session);
  if (req.session.user) {
    return next();
  }
  res.redirect("/login");
}

// Главная страница - список документов
app.get("/", (req, res) => {
  const username = req.session.user;
  db.all("SELECT * FROM docs ORDER BY updated_at DESC", [], (err, docs) => {
    if (err) {
      console.error("Error fetching docs:", err);
      return res.status(500).send("Database error");
    }
    res.render("index", { username: username, docs: docs || [] });
  });
});

app.get("/main", checkAuth, (req, res) => {
  const username = req.session.user;
  db.all("SELECT * FROM docs ORDER BY updated_at DESC", [], (err, docs) => {
    if (err) {
      console.error("Error fetching docs:", err);
      return res.status(500).send("Database error");
    }
    res.render("indexAccount", {
      username: username,
      docs: docs || [],
    });
  });
});

app.get("/mybooks", checkAuth, (req, res) => {
  const username = req.session.user;
  db.all("SELECT * FROM docs WHERE creator = ? ORDER BY updated_at DESC", [username], (err, docs) => {
    if (err) {
      console.error("Error fetching docs:", err);
      return res.status(500).send("Database error");
    }
    res.render("mydocs", {
      username: username,
      docs: docs || [],
    });
  });
});

// Страница создания нового документа
app.get("/newBook", checkAuth, (req, res) => {
  res.render("newDoc", { doc: null });
});

app.get("/register", (req, res) => {
  res.render("register");
});

app.get("/login", (req, res) => {
  res.render("login");
});

// Страница редактирования документа
app.get("/edit/:id", checkAuth, (req, res) => {
  const docId = req.params.id;

  db.get("SELECT * FROM docs WHERE id = ?", [docId], (err, doc) => {
    if (err) {
      console.error("Error fetching doc:", err);
      return res.status(500).send("Database error");
    }

    if (!doc) {
      return res.status(404).send("Document not found");
    }

    res.render("editDoc", { doc: doc });
  });
});

app.get("/open/:id", checkAuth, (req, res) => {
  const docId = req.params.id;

  db.get("SELECT * FROM docs WHERE id = ?", [docId], (err, doc) => {
    if (err) {
      console.error("Error fetching doc:", err);
      return res.status(500).send("Database error");
    }

    if (!doc) {
      return res.status(404).send("Document not found");
    }

    res.render("doc", { doc: doc });
  });
});

// Создание документа
app.post("/create", (req, res) => {
  const { title, text } = req.body;
  const username = req.session.user;

  if (!title || !text) {
    return res.status(400).send("Title and text are required");
  }

  db.run(
    `INSERT INTO docs (creator, title, text) VALUES (?, ?, ?)`,
    [username, title, text],
    function (err) {
      if (err) {
        console.error("Error creating doc:", err);
        return res.status(500).send("Error creating document");
      }
      console.log(`✅ Document created with ID: ${this.lastID}`);
      res.redirect("/main");
    }
  );
});
app.post("/register", (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).send("Title and text are required");
  }

  db.run(
    `INSERT INTO users (username, password) VALUES (?, ?)`,
    [username, password],
    function (err) {
      if (err) {
        console.error("Error creating doc:", err);
        return res.status(500).send("Error creating document");
      }
      console.log(`✅ Account created!`);
      res.redirect("/login");
    }
  );
});
app.post("/login", (req, res) => {
  const { username, password } = req.body;

  db.get(
    `SELECT * FROM users WHERE username = ? AND password = ?`,
    [username, password],
    (err, user) => {
      if (err) {
        return res.status(500).json({ error: "Server error!" });
      }
      if (!user) {
        return res.json({ error: "Password or Username incorrect" });
      }
      if (user.password !== password) {
        return res.json({ error: "Password or Username incorrect!" });
      }
      if (user) {
        req.session.user = user.username;
        res.redirect("/main");
      }
    }
  );
});
// Обновление документа
app.post("/update/:id", (req, res) => {
  const docId = req.params.id;
  const { title, text } = req.body;

  if (!title || !text) {
    return res.status(400).send("Title and text are required");
  }

  db.run(
    `UPDATE docs SET title = ?, text = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [title, text, docId],
    function (err) {
      if (err) {
        console.error("Error updating doc:", err);
        return res.status(500).send("Error updating document");
      }

      if (this.changes === 0) {
        return res.status(404).send("Document not found");
      }

      console.log(`✅ Document ${docId} updated`);
      res.redirect("/main");
    }
  );
});

// Удаление документа
app.post("/delete/:id", (req, res) => {
  const docId = req.params.id;

  db.run(`DELETE FROM docs WHERE id = ?`, [docId], function (err) {
    if (err) {
      console.error("Error deleting doc:", err);
      return res.status(500).send("Error deleting document");
    }

    if (this.changes === 0) {
      return res.status(404).send("Document not found");
    }

    console.log(`✅ Document ${docId} deleted`);
    res.redirect("/main");
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Server working! http://localhost:${PORT}`);
});
